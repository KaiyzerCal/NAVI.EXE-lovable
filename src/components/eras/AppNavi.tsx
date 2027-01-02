import SkinArt from "@/components/SkinArt";
import { useAppData } from "@/contexts/AppDataContext";
import { useMyForm } from "@/hooks/useMyForm";

/** Your Navi as it looks everywhere else in the app: same skin, style and form. */
export default function AppNavi({ px }: { px: number }) {
  const { profile } = useAppData();
  const form = useMyForm();
  return (
    <span className="flex shrink-0 items-end justify-center" style={{ width: px, height: px, filter: "drop-shadow(0 0 2px #fff) drop-shadow(0 0 7px var(--aura, #67e8f9))" }}>
      <SkinArt name={profile.equipped_skin} form={form} size={px} alt="" className="h-full w-full object-contain" />
    </span>
  );
}
