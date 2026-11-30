const $ = id => document.getElementById(id)
const { paces, timedExercises, guidedExercises } = window.breathExercises
const exercises = [...timedExercises, ...guidedExercises]
const cueKey = 'breath.cues'
const journalKey = 'breath.journal'
const cueDefaults = { sound: true, vibration: true, volume: 60 }
const vibrationSupported = typeof navigator.vibrate === 'function'
const AudioContextClass = window.AudioContext || window.webkitAudioContext

const labels = {
	inhale: 'Inhale',
	exhale: 'Exhale',
	'hold-full': 'Hold after inhale',
	'hold-empty': 'Hold after exhale'
}
const pausedLabel = 'Paused'
const pauseDetails = {
	manual: 'Breathe normally until you’re ready.',
	background: 'Resume to restart the interrupted round.'
}
const contractedScale = 'var(--contracted-scale)'
const scales = {
	inhale: [contractedScale, 1],
	exhale: [1, contractedScale],
	'hold-full': [1, 1],
	'hold-empty': [contractedScale, contractedScale],
	rest: [0.78, 0.78]
}
const waveFrames = [
	{ transform: 'scale(0.15)', opacity: 0 },
	{ transform: 'scale(0.36)', opacity: 0.95, offset: 0.22 },
	{ transform: 'scale(1)', opacity: 0, offset: 0.9 },
	{ transform: 'scale(1)', opacity: 0 }
]
const tones = {
	inhale: [330, 440],
	exhale: [440, 330],
	'hold-full': [440],
	'hold-empty': [330],
	rest: [392]
}

const rounds = $('rounds')
const pace = $('pace')
const sound = $('sound')
const vibration = $('vibration')
const volume = $('volume')
const volumeValue = $('volume-value')
const circle = $('circle')
const holdWave = $('hold-wave')
const phaseCountdown = $('phase-countdown')
const note = $('note')
const roundChoices = new Map()
const clockFormat = new Intl.DateTimeFormat(undefined, {
	dateStyle: 'medium',
	timeStyle: 'short'
})
const numberFormat = new Intl.NumberFormat(undefined, {
	maximumFractionDigits: 3
})

let exercise = exercises[0]
let session
let timer
let phaseAnimations = []
let audioContext
let cueId = 0
let wakeLock
let wakeRequest
let reflection
let entries = []
let cues = loadCues()

function loadCues() {
	try {
		const saved = JSON.parse(localStorage.getItem(cueKey))
		if (
			typeof saved?.sound === 'boolean' &&
			typeof saved.vibration === 'boolean'
		) {
			const validVolume =
				Number.isInteger(saved.volume) &&
				saved.volume >= 0 &&
				saved.volume <= 100
			return {
				sound: saved.sound,
				vibration: saved.vibration,
				volume: validVolume ? saved.volume : cueDefaults.volume
			}
		}
	} catch (error) {
		console.error('Could not read cue preferences', error)
	}
	return cueDefaults
}

function saveCue({ target }) {
	const value = target === volume ? target.valueAsNumber : target.checked
	const hadSound = cues.sound && cues.volume > 0
	cues = { ...cues, [target.id]: value }
	if (target === volume) {
		volumeValue.value = `${value}%`
	} else if (target === sound) {
		volume.disabled = !cues.sound
	}
	if (!hadSound && cues.sound && cues.volume > 0 && AudioContextClass) {
		// Enabling sound can require a user gesture even after practice has started.
		void resumeAudio().catch(error =>
			console.error('Could not enable the breathing cue', error)
		)
	}
	try {
		localStorage.setItem(cueKey, JSON.stringify(cues))
	} catch (error) {
		console.error('Could not save cue preferences', error)
	}
}

async function resumeAudio() {
	audioContext ??= new AudioContextClass()
	if (audioContext.state !== 'running') {
		await audioContext.resume()
	}
}

async function playTone(kind, isCurrent) {
	if (!AudioContextClass || !cues.sound || cues.volume === 0) {
		return
	}
	try {
		await resumeAudio()
		if (!isCurrent() || document.hidden || !cues.sound || cues.volume === 0) {
			return
		}
		const now = audioContext.currentTime
		const tone = audioContext.createOscillator()
		const gain = audioContext.createGain()
		const [pitch, endPitch] = tones[kind]
		tone.type = 'sine'
		tone.frequency.setValueAtTime(pitch, now)
		if (endPitch) {
			tone.frequency.exponentialRampToValueAtTime(endPitch, now + 0.18)
		}
		gain.gain.setValueAtTime(0, now)
		gain.gain.linearRampToValueAtTime((cues.volume / 100) * 0.12, now + 0.035)
		gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.22)
		tone.connect(gain)
		gain.connect(audioContext.destination)
		tone.start(now)
		tone.stop(now + 0.24)
	} catch (error) {
		console.error('Could not play the breathing cue', error)
	}
}

function playCue(kind) {
	const id = ++cueId
	void playTone(kind, () => id === cueId)
	if (cues.vibration && vibrationSupported && !document.hidden) {
		navigator.vibrate(35)
	}
}

async function requestWakeLock() {
	if (!navigator.wakeLock || wakeLock || wakeRequest || document.hidden) {
		return
	}
	const request = {}
	wakeRequest = request
	try {
		const lock = await navigator.wakeLock.request('screen')
		if (wakeRequest !== request || document.hidden) {
			await lock.release()
			return
		}
		wakeLock = lock
		lock.addEventListener(
			'release',
			() => {
				if (wakeLock === lock) {
					wakeLock = undefined
				}
			},
			{ once: true }
		)
	} catch (error) {
		console.error('Could not keep the screen awake', error)
	} finally {
		if (wakeRequest === request) {
			wakeRequest = undefined
		}
	}
}

function releaseWakeLock() {
	wakeRequest = undefined
	const lock = wakeLock
	wakeLock = undefined
	lock
		?.release()
		.catch(error =>
			console.error('Could not release the screen wake lock', error)
		)
}

function makeChoice(item) {
	const label = document.createElement('label')
	label.className = 'choice'
	const radio = document.createElement('input')
	radio.type = 'radio'
	radio.name = 'exercise'
	radio.value = item.id
	radio.checked = item === exercise
	radio.setAttribute('aria-labelledby', `name-${item.id}`)
	radio.setAttribute('aria-describedby', `description-${item.id}`)
	const copy = document.createElement('span')
	const name = document.createElement('strong')
	name.id = `name-${item.id}`
	name.textContent = item.name
	const description = document.createElement('span')
	description.id = `description-${item.id}`
	description.textContent = item.description
	copy.append(name, description)
	label.append(radio, copy)
	return label
}

function updateSetup() {
	const timed = Boolean(exercise.phases)
	$('timed-settings').setAttribute('aria-hidden', String(!timed))
	$('self-paced-settings').hidden = timed
	$('exercise-instructions').setAttribute(
		'aria-hidden',
		String(!exercise.prepare)
	)
	if (!timed) {
		return
	}
	const count = roundChoices.get(exercise.id) ?? exercise.rounds
	if (rounds.options.length !== exercise.maxRounds) {
		rounds.replaceChildren(
			...Array.from(
				{ length: exercise.maxRounds },
				(_, index) => new Option(index + 1)
			)
		)
	}
	rounds.value = count
	const factor = paces[pace.value]
	const seconds = exercise.phases.map(([, duration]) => duration * factor)
	const total =
		seconds.reduce((sum, value) => sum + value, 0) * count +
		(exercise.prepare?.seconds ?? 0) * factor
	$('pattern').textContent =
		seconds.map(value => numberFormat.format(value)).join(' / ') +
		' sec per phase'
	$('duration').textContent = formatDuration(total)
}

function formatDuration(seconds) {
	const rounded = Math.ceil(seconds)
	const minutes = Math.floor(rounded / 60)
	const remainder = rounded % 60
	return minutes
		? `About ${minutes} min${remainder ? ` ${remainder} sec` : ''}`
		: `About ${remainder} sec`
}

function show(view, heading) {
	for (const id of ['setup', 'practice', 'reflection', 'journal']) {
		$(id).hidden = id !== view
	}
	$('breath-header').hidden = view === 'practice'
	$('open-journal').hidden = view !== 'setup'
	window.scrollTo(0, 0)
	$(heading).focus({ preventScroll: true })
}

function begin(event) {
	event.preventDefault()
	const timed = Boolean(exercise.phases)
	const selectedPace = timed ? pace.value : 'self-paced'
	const warmup = exercise.prepare ? [exercise.prepare] : (exercise.intro ?? [])
	const steps =
		exercise.phases?.map(([kind, seconds]) => ({
			kind,
			label: labels[kind],
			detail: exercise.details?.[kind],
			seconds
		})) ?? exercise.steps
	session = {
		exercise,
		pace: selectedPace,
		factor: timed ? paces[selectedPace] : 1,
		total: timed ? Number(rounds.value) : exercise.rounds,
		completed: 0,
		steps,
		warmup,
		preparing: warmup.length > 0,
		stepIndex: 0,
		paused: false,
		restartRound: false
	}
	$('exercise-title').textContent = exercise.name
	$('orbit').hidden = !timed
	phaseCountdown.hidden = !timed
	$('pause').textContent = 'Pause'
	$('next').hidden = timed
	reserveInstructionSpace(timed ? [] : [...warmup, ...steps])
	show('practice', 'exercise-title')
	showStep()
	void requestWakeLock()
}

function reserveInstructionSpace(steps) {
	const pauseSteps = Object.values(pauseDetails).map(detail => ({
		label: pausedLabel,
		detail
	}))
	const instructions = steps.length ? [...steps, ...pauseSteps] : []
	// Overlay the possible steps so the tallest one sets the height at the current width.
	const samples = instructions.map(({ label, detail }) => {
		const sample = document.createElement('div')
		const title = document.createElement('h2')
		const description = document.createElement('p')
		title.textContent = label
		description.textContent = detail
		sample.append(title, description)
		return sample
	})
	$('instruction-space').replaceChildren(...samples)
}

function showStep(start = performance.now()) {
	const steps = session.preparing ? session.warmup : session.steps
	const step = steps[session.stepIndex]
	const lastStep =
		!session.preparing &&
		session.completed + 1 === session.total &&
		session.stepIndex + 1 === steps.length
	$('round-count').textContent = session.preparing
		? 'Preparation'
		: `Round ${session.completed + 1} of ${session.total}`
	$('phase-title').textContent = step.label
	$('phase-detail').textContent = step.detail ?? ''
	$('next').textContent = lastStep ? 'Finish' : 'Next'

	if (step.seconds) {
		const duration = step.seconds * session.factor * 1000
		const frames = scales[step.kind].map(scale => ({
			transform: `scale(${scale})`
		}))
		phaseAnimations.forEach(animation => animation.cancel())
		phaseAnimations = [circle.animate(frames, { duration, fill: 'both' })]
		if (step.kind === 'hold-full' || step.kind === 'hold-empty') {
			const waves = Math.max(1, Math.round(duration / 1000))
			phaseAnimations.push(
				holdWave.animate(waveFrames, {
					duration: duration / waves,
					iterations: waves
				})
			)
		}
		const elapsed = Math.max(0, performance.now() - start)
		phaseAnimations.forEach(animation => {
			animation.currentTime = elapsed
		})
		schedule(start + duration)
	}
	playCue(step.kind)
}

function updateCountdown(remaining) {
	const seconds = Math.max(1, Math.ceil(remaining / 1000))
	const label = `${seconds} s`
	if (phaseCountdown.textContent !== label) {
		phaseCountdown.textContent = label
	}
	return seconds
}

function schedule(deadline) {
	session.deadline = deadline
	const remaining = deadline - performance.now()
	const seconds = updateCountdown(remaining)
	timer = setTimeout(
		() => {
			const now = performance.now()
			if (now < deadline) {
				schedule(deadline)
				return
			}
			// Keep the pace steady through small timer delays and rebase after a long stall.
			advance(now - deadline <= 100 ? deadline : now)
		},
		Math.max(0, remaining - (seconds - 1) * 1000)
	)
}

function advance(start) {
	if (!session || session.paused) {
		return
	}
	if (document.hidden) {
		pause(true)
		return
	}
	session.stepIndex += 1
	const steps = session.preparing ? session.warmup : session.steps
	if (session.stepIndex === steps.length) {
		session.stepIndex = 0
		if (session.preparing) {
			session.preparing = false
		} else {
			session.completed += 1
		}
	}
	if (session.completed === session.total) {
		finish(false)
		return
	}
	showStep(start)
}

function pause(restartRound = false) {
	if (!session) {
		return
	}
	session.restartRound ||= restartRound
	$('phase-detail').textContent = session.restartRound
		? pauseDetails.background
		: pauseDetails.manual
	if (session.paused) {
		return
	}
	session.paused = true
	if (session.exercise.phases) {
		session.remaining = Math.max(0, session.deadline - performance.now())
		updateCountdown(session.remaining)
	}
	clearTimeout(timer)
	phaseAnimations.forEach(animation => animation.pause())
	cueId += 1
	releaseWakeLock()
	$('phase-title').textContent = pausedLabel
	$('pause').textContent = 'Resume'
	$('next').hidden = true
}

function resume() {
	if (document.hidden) {
		return
	}
	session.paused = false
	$('pause').textContent = 'Pause'
	$('next').hidden = Boolean(session.exercise.phases)
	if (session.restartRound) {
		session.restartRound = false
		session.stepIndex = 0
		showStep()
	} else {
		const step = (session.preparing ? session.warmup : session.steps)[
			session.stepIndex
		]
		$('phase-title').textContent = step.label
		$('phase-detail').textContent = step.detail ?? ''
		if (step.seconds) {
			phaseAnimations.forEach(animation => animation.play())
			schedule(performance.now() + session.remaining)
		}
		playCue(step.kind)
	}
	void requestWakeLock()
}

function finish(endedEarly) {
	if (!session) {
		return
	}
	clearTimeout(timer)
	phaseCountdown.hidden = true
	phaseAnimations.forEach(animation => animation.cancel())
	phaseAnimations = []
	cueId += 1
	releaseWakeLock()
	reflection = {
		exercise: session.exercise.name,
		pace: session.pace,
		roundsCompleted: session.completed,
		endedEarly
	}
	$('reflection-title').textContent = endedEarly
		? 'Session ended'
		: 'Session complete'
	$('session-result').textContent =
		`${reflection.exercise} · ${session.completed} of ${session.total} rounds`
	session = undefined
	note.value = ''
	$('save').disabled = true
	$('save-error').textContent = ''
	show('reflection', 'reflection-title')
}

function readEntries() {
	const saved = localStorage.getItem(journalKey)
	if (saved === null) {
		return []
	}
	const result = JSON.parse(saved)
	if (!Array.isArray(result)) {
		throw new Error('Invalid journal data')
	}
	return result
}

function saveNote(event) {
	event.preventDefault()
	if (!reflection || !note.value.trim()) {
		return
	}
	const entry = {
		note: note.value,
		timestamp: new Date().toISOString(),
		...reflection
	}
	try {
		localStorage.setItem(journalKey, JSON.stringify([entry, ...readEntries()]))
	} catch (error) {
		console.error('Could not save journal note', error)
		$('save-error').textContent =
			'Couldn’t save your note. You can copy it or try saving again.'
		return
	}
	reflection = undefined
	note.value = ''
	openJournal()
}

function openJournal() {
	$('entries').replaceChildren()
	$('export').disabled = true
	show('journal', 'journal-title')
	try {
		entries = readEntries().sort((a, b) =>
			b.timestamp.localeCompare(a.timestamp)
		)
		$('entries').replaceChildren(...entries.map(renderEntry))
		$('journal-status').textContent = entries.length
			? ''
			: 'No reflections yet.'
		$('export').disabled = false
	} catch (error) {
		console.error('Could not read journal entries', error)
		$('journal-status').textContent = 'Couldn’t open your journal.'
	}
}

function renderEntry(entry) {
	const item = document.createElement('li')
	item.className = 'panel entry'
	const date = document.createElement('time')
	date.dateTime = entry.timestamp
	date.textContent = clockFormat.format(new Date(entry.timestamp))
	const summary = document.createElement('p')
	const count = entry.roundsCompleted
	summary.className = 'entry-meta'
	const paceLabel = {
		standard: 'Standard',
		faster: 'Faster',
		'self-paced': 'Self-paced'
	}
	summary.textContent = `${entry.exercise} · ${paceLabel[entry.pace]} · ${count} ${count === 1 ? 'round' : 'rounds'}${entry.endedEarly ? ' · Ended early' : ''}`
	const text = document.createElement('p')
	text.className = 'entry-note'
	text.textContent = entry.note
	item.append(date, summary, text)
	return item
}

function exportJournal() {
	const now = new Date()
	const payload = { schemaVersion: 1, exportedAt: now.toISOString(), entries }
	const url = URL.createObjectURL(
		new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
	)
	const link = document.createElement('a')
	const date = [now.getFullYear(), now.getMonth() + 1, now.getDate()]
		.map(part => String(part).padStart(2, '0'))
		.join('-')
	link.href = url
	link.download = `breath-journal-${date}.json`
	document.body.append(link)
	link.click()
	link.remove()
	setTimeout(() => URL.revokeObjectURL(url), 60000)
}

$('timed-exercises').append(...timedExercises.map(makeChoice))
$('guided-exercises').append(...guidedExercises.map(makeChoice))
$('session-form').addEventListener('submit', begin)
$('session-form').addEventListener('change', event => {
	if (event.target.name === 'exercise') {
		exercise = exercises.find(item => item.id === event.target.value)
	} else if (event.target === rounds) {
		roundChoices.set(exercise.id, Number(rounds.value))
	} else if (event.target !== pace) {
		return
	}
	updateSetup()
})
sound.checked = cues.sound
vibration.checked = vibrationSupported && cues.vibration
volume.value = cues.volume
volumeValue.value = `${cues.volume}%`
volume.disabled = !cues.sound
if (!vibrationSupported) {
	vibration.disabled = true
	vibration.setAttribute('aria-describedby', 'vibration-help')
	$('vibration-help').hidden = false
}
vibration.addEventListener('change', saveCue)
sound.addEventListener('change', saveCue)
volume.addEventListener('input', saveCue)
$('pause').addEventListener('click', () => {
	if (session.paused) {
		resume()
	} else {
		pause()
	}
})
$('next').addEventListener('click', () => advance())
$('end').addEventListener('click', () => finish(true))
document.addEventListener('visibilitychange', () => {
	if (document.hidden) {
		pause(true)
	}
})
window.addEventListener('pagehide', () => pause(true))
$('reflection-form').addEventListener('submit', saveNote)
note.addEventListener('input', () => {
	$('save').disabled = !note.value.trim()
})
$('skip').addEventListener('click', () => {
	reflection = undefined
	note.value = ''
	show('setup', 'setup-title')
})
$('open-journal').addEventListener('click', openJournal)
$('back').addEventListener('click', () => show('setup', 'setup-title'))
$('export').addEventListener('click', exportJournal)
updateSetup()
