import { useEffect, useState } from "react";
import { useAppData } from "@/contexts/AppDataContext";
import { useOwner } from "@/hooks/useOwner";
import { FORM_EVENT, pickedForm, shownForm } from "@/lib/evolution";

/** The form your own Navi is showing right now. */
export function useMyForm() {
  const { profile } = useAppData();
  const owner = useOwner();
  const [picked, setPicked] = useState(pickedForm);
  useEffect(() => {
    const sync = () => setPicked(pickedForm());
    window.addEventListener(FORM_EVENT, sync);
    return () => window.removeEventListener(FORM_EVENT, sync);
  }, []);
  return shownForm(profile.navi_level ?? 1, picked, owner);
}
