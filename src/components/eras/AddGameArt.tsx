import { useState } from "react";
import { GAME_ART, addGameArt, useGameArt } from "./art";

// Shown only while the painted art is not in storage yet.
export default function AddGameArt() {
  const { missing } = useGameArt(GAME_ART);
  const [note, setNote] = useState("");
  if (!missing) return null;
  return (
    <div className="rounded-lg border border-dashed border-border p-3 text-xs text-muted-foreground space-y-2">
      <p>The painted art is not added yet.</p>
      <label className="inline-block cursor-pointer text-primary">
        Add game art
        <input
          type="file"
          accept="image/webp"
          multiple
          className="sr-only"
          onChange={async (e) => {
            if (!e.target.files?.length) return;
            const failed = await addGameArt(e.target.files);
            if (failed) setNote(`${failed} file(s) did not save.`);
            else window.location.reload();
          }}
        />
      </label>
      {note && <p className="text-destructive">{note}</p>}
    </div>
  );
}
