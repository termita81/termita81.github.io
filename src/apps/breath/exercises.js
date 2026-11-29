window.breathExercises = {
	paces: { standard: 1, faster: 0.75 },

	timedExercises: [
		{
			id: 'resonant',
			name: 'Resonant Breathing',
			description: 'An even inhale and exhale.',
			rounds: 10,
			maxRounds: 20,
			phases: [
				['inhale', 5.5],
				['exhale', 5.5]
			]
		},
		{
			id: 'box',
			name: 'Box Breathing',
			description: 'Four equal phases.',
			rounds: 6,
			maxRounds: 20,
			phases: [
				['inhale', 4],
				['hold-full', 4],
				['exhale', 4],
				['hold-empty', 4]
			]
		},
		{
			id: 'extended-box',
			name: 'Extended-Exhale Box Breathing',
			description: 'Longer exhale, shorter hold.',
			rounds: 6,
			maxRounds: 20,
			phases: [
				['inhale', 4],
				['hold-full', 4],
				['exhale', 6],
				['hold-empty', 2]
			]
		},
		{
			id: '478',
			name: '4–7–8 Breathing',
			description: 'A short inhale, a hold and a slow exhale.',
			rounds: 4,
			maxRounds: 4,
			prepare: {
				kind: 'exhale',
				label: 'Exhale to prepare',
				detail: 'Breathe out through your mouth with a soft whoosh.',
				seconds: 4
			},
			details: {
				inhale: 'Breathe in quietly through your nose.',
				exhale: 'Breathe out through your mouth with a soft whoosh.'
			},
			phases: [
				['inhale', 4],
				['hold-full', 7],
				['exhale', 8]
			]
		}
	],

	guidedExercises: [
		{
			id: 'alternate-nostril',
			name: 'Alternate-nostril breathing',
			description: 'Switch sides as you breathe.',
			rounds: 5,
			steps: [
				{
					kind: 'inhale',
					label: 'Inhale through the left',
					detail:
						'Gently close your right nostril with your thumb and breathe in through the left.'
				},
				{
					kind: 'exhale',
					label: 'Exhale through the right',
					detail:
						'Close your left nostril with your ring finger. After a brief pause, release your thumb and breathe out.'
				},
				{
					kind: 'inhale',
					label: 'Inhale through the right',
					detail:
						'Briefly close both nostrils, then reopen the right side and breathe in.'
				},
				{
					kind: 'exhale',
					label: 'Exhale through the left',
					detail:
						'Close your right nostril. After a brief pause, release the left side and breathe out.'
				}
			]
		},
		{
			id: 'coordination',
			name: 'Breathing coordination',
			description: 'Let a softly spoken count follow your exhale.',
			rounds: 10,
			steps: [
				{
					kind: 'inhale',
					label: 'Breathe in gently',
					detail:
						'Sit upright, relax your shoulders and take a soft breath in through your nose.'
				},
				{
					kind: 'exhale',
					label: 'Count softly as you exhale',
					detail:
						'Count aloud from one to ten, repeating as long as comfortable. Let your voice fade to a whisper, then silently mouth the count as the breath ends.'
				}
			]
		},
		{
			id: 'three-part',
			name: 'Three-part yogic breathing',
			description: 'Feel the breath through the belly, ribs and chest.',
			rounds: 12,
			intro: [
				{
					kind: 'rest',
					label: 'Notice your belly',
					detail:
						'Sit upright. Rest a hand over your navel and feel it rise and fall for a few easy breaths.'
				},
				{
					kind: 'rest',
					label: 'Notice your lower ribs',
					detail:
						'Move your hand to your lower ribs. Feel them widen as you inhale and settle as you exhale.'
				},
				{
					kind: 'rest',
					label: 'Notice your chest',
					detail:
						'Rest your hand just below your collarbone. Take a few breaths and notice the movement there.'
				}
			],
			steps: [
				{
					kind: 'inhale',
					label: 'Inhale in three parts',
					detail:
						'Let your belly expand, then your lower ribs, then your chest in one easy breath.'
				},
				{
					kind: 'exhale',
					label: 'Exhale in reverse',
					detail:
						'Let your chest soften first, followed by your ribs and then your belly.'
				}
			]
		}
	]
}
