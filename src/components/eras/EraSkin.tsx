import { useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";
import { ERA_MODE_EVENT, eraMode } from "@/lib/eraMode";

/** Applies the chosen era's look to the whole app, and opens the app on that world. */
export default function EraSkin() {
  const { user } = useAuth();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [, setTick] = useState(0);
  const landed = useRef(false);
  const mode = user ? eraMode(user.id) : null;

  useEffect(() => {
    const sync = () => setTick((n) => n + 1);
    window.addEventListener(ERA_MODE_EVENT, sync);
    return () => window.removeEventListener(ERA_MODE_EVENT, sync);
  }, []);

  useEffect(() => {
    if (mode) document.documentElement.dataset.era = String(mode);
    else delete document.documentElement.dataset.era;
    return () => { delete document.documentElement.dataset.era; };
  }, [mode]);

  useEffect(() => {
    if (!user || landed.current) return;
    landed.current = true;
    if (mode && pathname === "/") navigate("/eras", { replace: true });
  }, [user, mode, pathname, navigate]);

  return null;
}
