// 收到推播時顯示通知，點了打開那趟旅程。由 vite.config.js 的 importScripts 併進 service worker
self.addEventListener("push", (e) => {
    let message = {};
    try { message = e.data.json(); } catch { /* 內容讀不到時仍要顯示，否則 iPhone 會取消通知權限 */ }
    e.waitUntil(self.registration.showNotification(message.title || "旅遊小工具", {
        body: message.body || "旅程有新的更新", icon: "/icon-192.png", data: { url: message.url || "/" },
    }));
});

self.addEventListener("notificationclick", (e) => {
    e.notification.close();
    const url = e.notification.data?.url || "/";
    e.waitUntil((async () => {
        const [open] = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
        if (!open) return self.clients.openWindow(url);
        open.postMessage({ type: "open", url });
        return open.focus();
    })());
});
