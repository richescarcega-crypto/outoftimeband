// The app's one service worker (a page can have only one): the app's own files for opening with no signal (SHOW-1),
// then OneSignal's push alerts. The offline part comes first and needs no other site.
importScripts("oot-offline-sw.js");
importScripts("https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.sw.js");
