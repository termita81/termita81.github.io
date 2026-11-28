if ('serviceWorker' in navigator) {
	navigator.serviceWorker
		.register('/serviceWorker.js', { updateViaCache: 'none' })
		.then(function (registration) {
			console.log('Service Worker registered with scope:', registration.scope)
		})
		.catch(function (error) {
			console.error('Service Worker registration failed:', error)
		})
} else {
	console.error('No service worker!')
}
