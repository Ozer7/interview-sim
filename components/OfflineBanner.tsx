"use client";

import { useEffect, useState } from "react";

/** Site-wide strip that appears when the browser goes offline and clears itself when it's back. */
export default function OfflineBanner() {
  const [offline, setOffline] = useState(false);
  const [back, setBack] = useState(false);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const goOff = () => {
      setOffline(true);
      setBack(false);
    };
    const goOn = () => {
      setOffline((was) => {
        if (was) {
          setBack(true);
          clearTimeout(t);
          t = setTimeout(() => setBack(false), 3000);
        }
        return false;
      });
    };
    if (!navigator.onLine) goOff();
    window.addEventListener("offline", goOff);
    window.addEventListener("online", goOn);
    return () => {
      window.removeEventListener("offline", goOff);
      window.removeEventListener("online", goOn);
      clearTimeout(t);
    };
  }, []);

  if (!offline && !back) return null;
  return (
    <div className={`net-banner no-print ${offline ? "off" : "on"}`} role="status" aria-live="polite">
      {offline
        ? "You're offline. Check your internet connection; nothing you've saved is lost."
        : "You're back online."}
    </div>
  );
}
