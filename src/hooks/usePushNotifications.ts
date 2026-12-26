import { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useAppData } from "@/contexts/AppDataContext";

function urlBase64ToUint8Array(base64Url: string): Uint8Array {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  return Uint8Array.from([...raw].map((c) => c.charCodeAt(0)));
}

export function isPushSupported() {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
}

// The server's own key, so the browser can never subscribe with the wrong one.
async function serverKey(): Promise<string> {
  try {
    const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/push-notify`);
    const { publicKey } = await res.json();
    if (publicKey) return publicKey;
  } catch { /* fall back to the built-in key */ }
  return import.meta.env.VITE_VAPID_PUBLIC_KEY;
}

export function usePushNotifications() {
  const { user } = useAuth();
  const { profile, updateProfile } = useAppData();
  const [subscribed, setSubscribed] = useState(false);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isPushSupported()) {
      setChecking(false);
      return;
    }
    if (!user) return;
    // On only if this browser is subscribed AND the server has it for this account.
    navigator.serviceWorker.ready
      .then((reg) => reg.pushManager.getSubscription())
      .then(async (sub) => {
        if (!sub) return setSubscribed(false);
        const { data } = await (supabase as any)
          .from("push_subscriptions").select("id").eq("user_id", user.id).eq("endpoint", sub.endpoint);
        setSubscribed(!!data?.length);
      })
      .catch(() => setSubscribed(false))
      .finally(() => setChecking(false));
  }, [user]);

  const setPushFlag = useCallback(
    (value: boolean) => updateProfile({ notification_settings: { ...profile.notification_settings, push: value } }),
    [profile.notification_settings, updateProfile]
  );

  const subscribe = useCallback(async () => {
    if (!user || !isPushSupported()) {
      setError("Push notifications aren't supported in this browser.");
      return false;
    }
    setError(null);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setError("Notification permission was denied.");
        return false;
      }
      const reg = await navigator.serviceWorker.ready;
      const key = urlBase64ToUint8Array(await serverKey());
      // A leftover subscription made with another key would block the new one.
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: key.slice().buffer as ArrayBuffer,
      });
      const { error: saveError } = await (supabase as any)
        .from("push_subscriptions")
        .upsert({ user_id: user.id, subscription: sub.toJSON() }, { onConflict: "user_id,endpoint" });
      if (saveError) throw new Error(saveError.message);
      await setPushFlag(true);
      setSubscribed(true);
      return true;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to subscribe to push notifications.");
      return false;
    }
  }, [user, setPushFlag]);

  const unsubscribe = useCallback(async () => {
    if (!isPushSupported()) return;
    try {
      const reg = await navigator.serviceWorker.ready;
      const sub = await reg.pushManager.getSubscription();
      if (sub) {
        if (user) await (supabase as any).from("push_subscriptions").delete().eq("user_id", user.id).eq("endpoint", sub.endpoint);
        await sub.unsubscribe();
      }
      await setPushFlag(false);
      setSubscribed(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Failed to unsubscribe.");
    }
  }, [user, setPushFlag]);

  return { subscribed, checking, error, subscribe, unsubscribe, supported: isPushSupported() };
}
