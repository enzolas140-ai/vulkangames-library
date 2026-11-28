/*! coi-serviceworker v0.1.7 - adapted for on-demand PS2 and PSP; upstream MIT license */
if (typeof window === "undefined") {
    self.addEventListener("install", () => self.skipWaiting());
    self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));
    self.addEventListener("fetch", function (event) {
        const request = event.request;
        if (request.cache === "only-if-cached" && request.mode !== "same-origin") return;
        const url = new URL(request.url);
        const base = self.location.pathname.replace(/coi-serviceworker[.]js$/, "");
        const isSiteRoot = url.pathname === base || url.pathname === base + "index.html";
        const isPs2Page = url.pathname === base + "emulators/ps2/" || url.pathname === base + "emulators/ps2/index.html";
        const isolatePs2Navigation = request.mode === "navigate" &&
            url.searchParams.get("embedPs2") === "1" && (isSiteRoot || isPs2Page);
        const isolatePspNavigation = request.mode === "navigate" &&
            url.searchParams.get("isolatePsp") === "1" && isSiteRoot;
        const isolateThisNavigation = isolatePs2Navigation || isolatePspNavigation;
        if (!isolateThisNavigation) return;
        event.respondWith(fetch(request).then((response) => {
            if (response.status === 0) return response;
            const headers = new Headers(response.headers);
            headers.set("Cross-Origin-Embedder-Policy", "credentialless");
            headers.set("Cross-Origin-Resource-Policy", "cross-origin");
            headers.set("Cross-Origin-Opener-Policy", "same-origin");
            return new Response(response.body, {
                status: response.status,
                statusText: response.statusText,
                headers
            });
        }));
    });
} else {
    (() => {
        const coi = {
            shouldRegister: () => true,
            shouldDeregister: () => false,
            coepCredentialless: () => true,
            doReload: () => window.location.reload(),
            quiet: false,
            ...window.coi
        };
        const navigatorRef = navigator;
        if (navigatorRef.serviceWorker && navigatorRef.serviceWorker.controller) {
            navigatorRef.serviceWorker.controller.postMessage({
                type: "coepCredentialless",
                value: true
            });
        }
        if (window.crossOriginIsolated !== false || !coi.shouldRegister()) return;
        if (!window.isSecureContext || !navigatorRef.serviceWorker) return;
        navigatorRef.serviceWorker.register(window.document.currentScript.src).then(
            (registration) => {
                registration.addEventListener("updatefound", () => coi.doReload());
                if (registration.active && !navigatorRef.serviceWorker.controller) coi.doReload();
            },
            (error) => {
                if (!coi.quiet) console.error("COOP/COEP Service Worker failed to register:", error);
            }
        );
    })();
}