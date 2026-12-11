// A service worker is required: run.mjs calls chrome.action.openPopup() from here.
chrome.runtime.onInstalled.addListener(() => console.log('Recording Test Extension installed'));
