import { useEffect, useState } from "react";
import { Capacitor } from "@capacitor/core";
import { Smartphone, X } from "lucide-react";
import HudCard from "@/components/HudCard";

const KEY = "navi_install_dismissed";

/** Offers to put Navi on the home screen. iPhones have no prompt, so they get the steps. */
export default function InstallApp() {
  const [prompt, setPrompt] = useState<any>(null);
  const [hidden, setHidden] = useState(() => !!localStorage.getItem(KEY));
  const installed = Capacitor.isNativePlatform() || window.matchMedia?.("(display-mode: standalone)").matches || (navigator as any).standalone;
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    const keep = (e: Event) => { e.preventDefault(); setPrompt(e); };
    window.addEventListener("beforeinstallprompt", keep);
    return () => window.removeEventListener("beforeinstallprompt", keep);
  }, []);

  if (hidden || installed || (!prompt && !ios)) return null;
  const close = () => { localStorage.setItem(KEY, "1"); setHidden(true); };
  const install = async () => { prompt.prompt(); await prompt.userChoice; setPrompt(null); close(); };

  return (
    <HudCard title="PUT NAVI ON YOUR PHONE" icon={<Smartphone size={14} />}>
      <div className="flex items-start gap-2">
        <p className="flex-1 text-xs font-body text-muted-foreground">
          {ios && !prompt ? "Tap Share in Safari, then Add to Home Screen. Alerts work from there." : "It opens like an app and can send you alerts."}
        </p>
        {prompt && <button onClick={install} className="px-3 py-1.5 rounded border border-primary/30 bg-primary/10 text-primary text-[10px] font-mono">INSTALL</button>}
        <button onClick={close} aria-label="Dismiss" className="p-1 text-muted-foreground"><X size={14} /></button>
      </div>
    </HudCard>
  );
}
