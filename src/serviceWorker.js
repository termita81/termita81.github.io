const APPS_CACHE_NAME = 'apps-cache-v1'
const APP_CACHE_PREFIX = 'apps-cache-v2-'

const APPS_PAGE_URLS = [
	'/apps/index.html',
	'/apps/versions.json',
	'/scripts/apps.js',
	'/styles/main.css',
	'/scripts/theme.js',
	'/installServiceWorker.js',
	'/manifest.json',
	'/icons/icon-192.png'
]

const APP_METADATA_STORE = 'appMetadata'
const APP_INDEX_STORE = 'appIndex'

function openMetadataDB() {
	return new Promise((resolve, reject) => {
		const request = indexedDB.open('apps', 1)

		request.onerror = () => reject(request.error)
		request.onsuccess = () => resolve(request.result)

		request.onupgradeneeded = event => {
			const db = event.target.result
			if (!db.objectStoreNames.contains(APP_METADATA_STORE)) {
				db.createObjectStore(APP_METADATA_STORE, { keyPath: 'appName' })
			}
			if (!db.objectStoreNames.contains(APP_INDEX_STORE)) {
				db.createObjectStore(APP_INDEX_STORE, {
					keyPath: 'appName',
					autoIncrement: false
				})
			}
		}
	})
}

async function getInstalledApps() {
	try {
		const db = await openMetadataDB()
		const tx = db.transaction(APP_METADATA_STORE, 'readonly')
		const store = tx.objectStore(APP_METADATA_STORE)
		const all = await new Promise((resolve, reject) => {
			const req = store.getAll()
			req.onsuccess = () => resolve(req.result)
			req.onerror = () => reject(req.error)
		})
		db.close()
		return all.reduce((acc, app) => {
			if (app && app.version) {
				acc[app.appName] = app.version
			}
			return acc
		}, {})
	} catch (error) {
		console.error('Failed to get installed apps:', error)
		return {}
	}
}

async function clearInstalledVersion(appName) {
	try {
		const db = await openMetadataDB()
		const tx = db.transaction(APP_METADATA_STORE, 'readwrite')
		await new Promise((resolve, reject) => {
			tx.oncomplete = () => resolve()
			tx.onerror = () => reject(tx.error)
			tx.onabort = () => reject(tx.error)
			tx.objectStore(APP_METADATA_STORE).delete(appName)
		})
		db.close()
		return true
	} catch (error) {
		console.error(`Failed to clear ${appName}:`, error)
		return false
	}
}

self.addEventListener('message', function (event) {
	if (event.data && event.data.type === 'CHECK_VERSIONS') {
		event.waitUntil(fetch('/apps/versions.json')
			.then(response => response.json())
			.then(async versions => {
				const installedApps = await getInstalledApps()
				const updates = {}
				Object.keys(versions).forEach(appName => {
					if (appName === 'site') {
						return
					}
					const installedVersion = installedApps[appName]
					if (
						installedVersion &&
						versions[appName].version > installedVersion
					) {
						updates[appName] = versions[appName].version
					}
				})

				const clients = await self.clients.matchAll({ type: 'window' })
				clients.forEach(client => {
					client.postMessage({ type: 'APPS_UPDATED', updates: updates })
				})
			})
			.catch(error => {
				console.error('Failed to fetch versions:', error)
			}))
	}

	if (event.data && event.data.type === 'GET_INSTALLED_APPS') {
		event.waitUntil(getInstalledApps().then(apps => {
			event.ports[0].postMessage({ type: 'INSTALLED_APPS', apps })
		}))
		return
	}

	if (!event.data || !event.ports[0]) {
		return
	}

	if (event.data.type === 'INSTALL_APP') {
		const appName = event.data.appName
		const version = event.data.version
		event.waitUntil(
			installAndStore(appName, version)
				.then(success => {
					if (success) {
						event.ports[0].postMessage({
							success: true,
							type: 'INSTALL_COMPLETE',
							appName: appName
						})
					} else {
						event.ports[0].postMessage({
							success: false,
							type: 'INSTALL_ERROR',
							appName: appName
						})
					}
				})
				.catch(error => {
					console.error('Install failed:', error)
					event.ports[0].postMessage({
						success: false,
						type: 'INSTALL_ERROR',
						appName: appName,
						error: error.message
					})
				})
		)
	}

	if (event.data.type === 'UNINSTALL_APP') {
		const appName = event.data.appName
		event.waitUntil(
			uninstallApp(appName)
				.then(() => {
					event.ports[0].postMessage({
						success: true,
						type: 'UNINSTALL_COMPLETE',
						appName: appName
					})
				})
				.catch(error => {
					console.error('Uninstall failed:', error)
					event.ports[0].postMessage({
						success: false,
						type: 'UNINSTALL_ERROR',
						appName: appName,
						error: error.message
					})
				})
		)
	}

	if (event.data && event.data.type === 'UPDATE_APP') {
		const appName = event.data.appName
		const newVersion = event.data.newVersion
		const oldVersion = event.data.oldVersion
		event.waitUntil(
			updateApp(appName, newVersion, oldVersion)
				.then(success => {
					if (success) {
						event.ports[0].postMessage({
							success: true,
							type: 'UPDATE_COMPLETE',
							appName: appName
						})
					} else {
						event.ports[0].postMessage({
							success: false,
							type: 'UPDATE_ERROR',
							appName: appName
						})
					}
				})
				.catch(error => {
					console.error('Update failed:', error)
					event.ports[0].postMessage({
						success: false,
						type: 'UPDATE_ERROR',
						appName: appName,
						error: error.message
					})
				})
		)
	}
})

async function cacheAppsPage() {
	const cache = await caches.open(APPS_CACHE_NAME)
	await cache.addAll(APPS_PAGE_URLS.map(url => new Request(new URL(url, self.location.origin), {
		cache: 'reload'
	})))
}

async function installAndStore(appName, version) {
	await cacheAppsPage()
	const appUrl = new URL(`/apps/${appName}/`, self.location.origin)
	const response = await fetch(new URL('offline.json', appUrl), {
		cache: 'reload'
	})
	if (!response.ok) {
		throw new Error(`Failed to load offline files for ${appName}: ${response.status}`)
	}

	const { files } = await response.json()
	const requests = files.map(file => new Request(new URL(file, appUrl), {
		cache: 'reload'
	}))
	const cache = await caches.open(APP_CACHE_PREFIX + appName)
	// addAll commits the complete download together, preserving an existing install on failure.
	await cache.addAll(requests)
	await storeInstalledVersion(appName, version)
	console.log(`Installed ${appName} ${version}`)
	return true
}

async function updateApp(appName, newVersion, oldVersion) {
	const success = await installAndStore(appName, newVersion)
	if (success) {
		console.log(`Updated ${appName} from ${oldVersion} to ${newVersion}`)
	}
	return success
}

async function storeInstalledVersion(appName, version) {
	const db = await openMetadataDB()
	try {
		const tx = db.transaction(APP_METADATA_STORE, 'readwrite')
		await new Promise((resolve, reject) => {
			tx.oncomplete = () => resolve()
			tx.onerror = () => reject(tx.error)
			tx.onabort = () => reject(tx.error)
			tx.objectStore(APP_METADATA_STORE).put({
				appName,
				version,
				installedAt: new Date().toISOString()
			})
		})
	} finally {
		db.close()
	}
}

async function uninstallApp(appName) {
	await caches.delete(APP_CACHE_PREFIX + appName)
	const cache = await caches.open(APPS_CACHE_NAME)
	const keys = await cache.keys()
	const appUrl = new URL(`/apps/${appName}/`, self.location.origin).href
	await Promise.all(
		keys
			.filter(key => key.url.startsWith(appUrl))
			.map(key => cache.delete(key))
	)

	if (!await clearInstalledVersion(appName)) {
		throw new Error(`Failed to clear installed version for ${appName}`)
	}
	console.log(`Uninstalled ${appName}`)
	return true
}

async function getAppResponse(request) {
	const url = new URL(request.url)
	if (request.mode === 'navigate' && url.origin === self.location.origin) {
		if (url.pathname === '/apps' || url.pathname === '/apps/') {
			url.pathname = '/apps/index.html'
		} else if (/^\/apps\/[^/]+\/?$/.test(url.pathname)) {
			url.pathname = url.pathname.replace(/\/$/, '') + '/index.html'
		}
		url.search = ''
	}

	const cacheNames = await caches.keys()
	const appCaches = cacheNames.filter(name => name.startsWith(APP_CACHE_PREFIX))
	for (const cacheName of [...appCaches, APPS_CACHE_NAME]) {
		const response = await caches.match(url.href, { cacheName, ignoreSearch: true })
		if (response) {
			return response
		}
	}
	return fetch(request)
}

self.addEventListener('fetch', event => {
	if (event.request.method === 'GET') {
		event.respondWith(getAppResponse(event.request))
	}
})

self.addEventListener('install', event => {
	event.waitUntil(self.skipWaiting())
})

self.addEventListener('activate', event => {
	event.waitUntil(self.clients.claim())
})
