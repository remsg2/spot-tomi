"use client";

import { useTheme } from "next-themes";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { CloseIcon } from "@/components/map/icons";
import { tm } from "@/i18n/map.fr";
import { shareFr as ts } from "@/i18n/share.fr";
import { cn } from "@/lib/cn";
import { storyFileName, type StoryTheme } from "@/lib/share/access";

type Story = { state: "loading" } | { state: "error" } | { state: "ready"; file: File; url: string };

const noSubscribe = () => () => {};

/** Le navigateur sait-il partager une image (mobile) ? */
function canShareFiles(): boolean {
  if (typeof navigator.canShare !== "function") return false;
  try {
    return navigator.canShare({ files: [new File([new Uint8Array(1)], "story.png", { type: "image/png" })] });
  } catch {
    return false;
  }
}

/** Liens de partage directs, pour les navigateurs sans feuille de partage (ordinateur). */
function webIntents(url: string, text: string) {
  const u = encodeURIComponent(url);
  const t = encodeURIComponent(text);
  return [
    { name: "WhatsApp", href: `https://wa.me/?text=${t}%20${u}` },
    { name: "X", href: `https://x.com/intent/post?text=${t}&url=${u}` },
    { name: "Facebook", href: `https://www.facebook.com/sharer/sharer.php?u=${u}` },
  ];
}

/**
 * Feuille « Partager ce sticker » (auteur ou admin, sticker publié) : l'image de
 * story est préchargée dès l'ouverture, pour que le partage parte dans le même
 * geste que le toucher (Safari refuse navigator.share après une longue attente).
 * « Partager en story » copie aussi le lien, à coller dans le sticker Lien
 * d'Instagram. Sans partage de fichiers (ordinateur) : téléchargement de l'image.
 */
export function ShareSheet({
  open,
  onClose,
  spotId,
  name,
}: {
  open: boolean;
  onClose: () => void;
  spotId: string;
  name: string;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const { resolvedTheme } = useTheme();
  const [theme, setTheme] = useState<StoryTheme | null>(null);
  const [stories, setStories] = useState<Partial<Record<StoryTheme, Story>>>({});
  const [status, setStatus] = useState<string | null>(null);
  const origin = useSyncExternalStore(noSubscribe, () => window.location.origin, () => "");
  const link = `${origin}/spots/${spotId}`;
  const canShare = {
    link: useSyncExternalStore(noSubscribe, () => typeof navigator.share === "function", () => false),
    files: useSyncExternalStore(noSubscribe, canShareFiles, () => false),
  };
  const urls = useRef<string[]>([]);

  const current: StoryTheme = theme ?? (resolvedTheme === "dark" ? "dark" : "light");
  const story = stories[current];

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  // Précharge l'image du thème affiché (une fois par thème, sans l'annuler si la feuille se ferme).
  const requested = useRef(new Set<StoryTheme>());
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (!open || requested.current.has(current)) return;
    requested.current.add(current);
    const theme = current;
    setStories((all) => ({ ...all, [theme]: { state: "loading" } }));
    fetch(`/spots/${spotId}/story?theme=${theme}`)
      .then(async (response) => {
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const blob = await response.blob();
        const file = new File([blob], storyFileName(name), { type: "image/png" });
        const url = URL.createObjectURL(file);
        urls.current.push(url);
        setStories((all) => ({ ...all, [theme]: { state: "ready", file, url } }));
      })
      .catch(() => {
        requested.current.delete(theme);
        setStories((all) => ({ ...all, [theme]: { state: "error" } }));
      });
  }, [open, current, spotId, name, attempt]);

  useEffect(() => () => urls.current.forEach((url) => URL.revokeObjectURL(url)), []);

  function say(message: string) {
    setStatus(message);
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(link);
      say(ts.sheet.copied);
    } catch {
      say(ts.sheet.copyFailed);
    }
  }

  async function shareStory() {
    if (story?.state !== "ready") return;
    // Pas d'await avant navigator.share : le geste de l'utilisateur doit rester valable.
    const copied = navigator.clipboard?.writeText(link).then(
      () => true,
      () => false,
    );
    try {
      await navigator.share({ files: [story.file], title: name });
      say((await copied) ? ts.sheet.storyShared : ts.sheet.linkHint);
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      say(ts.sheet.shareFailed);
    }
  }

  async function sendLink() {
    try {
      await navigator.share({ title: name, text: tm.spot.shareText(name), url: link });
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
      say(tm.spot.shareFailed);
    }
  }

  const retry = () => setAttempt((n) => n + 1);
  const button =
    "flex min-h-12 w-full items-center justify-center gap-2 rounded-[14px] px-4 text-[15px] font-bold focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-text disabled:opacity-60";

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="share-title"
      data-testid="share-sheet"
      onClose={() => {
        setStatus(null);
        onClose();
      }}
      onClick={(event) => {
        if (event.target === dialogRef.current) onClose();
      }}
      className="m-0 mt-auto max-h-[92dvh] w-full max-w-none rounded-t-[26px] bg-card p-0 text-text shadow-card-lg backdrop:bg-black/50 md:m-auto md:max-w-md md:rounded-[22px]"
    >
      <div className="flex flex-col gap-3 px-5 pt-4 pb-[calc(20px+env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between gap-3">
          <h2 id="share-title" className="font-display text-xl font-normal">
            {ts.sheet.title}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={ts.sheet.close}
            className="flex size-11 items-center justify-center rounded-full bg-soft"
          >
            <CloseIcon />
          </button>
        </div>

        <div className="flex justify-center">
          <div className="relative aspect-[9/16] h-[min(300px,38dvh)] overflow-hidden rounded-[14px] bg-soft shadow-card-lg">
            {story?.state === "ready" ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={story.url} alt={ts.sheet.previewAlt(name)} className="size-full object-cover" data-testid="story-preview" />
            ) : (
              <div className="flex size-full flex-col items-center justify-center gap-2 p-3 text-center text-xs font-semibold text-muted">
                {story?.state === "error" ? (
                  <>
                    <span>{ts.sheet.previewFailed}</span>
                    <button type="button" onClick={retry} className="min-h-11 rounded-full bg-card px-4 text-text">
                      {ts.sheet.retry}
                    </button>
                  </>
                ) : (
                  <span aria-live="polite">{ts.sheet.preparing}</span>
                )}
              </div>
            )}
          </div>
        </div>

        <div role="radiogroup" aria-label={ts.sheet.themeLabel} className="flex justify-center gap-2">
          {(["light", "dark"] as const).map((value) => (
            <button
              key={value}
              type="button"
              role="radio"
              aria-checked={current === value}
              onClick={() => setTheme(value)}
              className={cn(
                "min-h-9 rounded-full border px-4 text-[13px] font-semibold",
                current === value ? "border-text bg-text text-card" : "border-line text-text",
              )}
            >
              {value === "light" ? ts.sheet.light : ts.sheet.dark}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor="share-link" className="text-xs font-semibold text-muted">
            {ts.sheet.linkLabel}
          </label>
          <div className="flex items-center gap-2 rounded-[14px] border border-dashed border-dash py-1 pr-1 pl-3">
            <input
              id="share-link"
              readOnly
              value={link}
              onFocus={(event) => event.currentTarget.select()}
              className="min-w-0 flex-1 bg-transparent text-base outline-none md:text-sm"
            />
            <button type="button" onClick={copyLink} className="min-h-10 rounded-[10px] bg-year px-3 text-sm font-bold text-on-year">
              {ts.sheet.copy}
            </button>
          </div>
          <p className="text-xs text-muted">{ts.sheet.linkHint}</p>
        </div>

        {canShare.files ? (
          <button
            type="button"
            onClick={shareStory}
            disabled={story?.state !== "ready"}
            className={cn(button, "bg-band text-white dark:bg-text dark:text-card")}
          >
            {story?.state === "loading" ? ts.sheet.preparing : ts.sheet.shareStory}
          </button>
        ) : story?.state === "ready" ? (
          <a href={story.url} download={story.file.name} className={cn(button, "bg-band text-white dark:bg-text dark:text-card")}>
            {ts.sheet.download}
          </a>
        ) : (
          <button type="button" disabled className={cn(button, "bg-band text-white dark:bg-text dark:text-card")}>
            {story?.state === "error" ? ts.sheet.previewFailed : ts.sheet.preparing}
          </button>
        )}

        {canShare.link ? (
          <button type="button" onClick={sendLink} className={cn(button, "bg-soft text-text")}>
            {ts.sheet.sendLink}
          </button>
        ) : (
          <div className="flex flex-wrap items-center justify-center gap-2 text-sm">
            <span className="text-muted">{ts.sheet.others}</span>
            {webIntents(link, tm.spot.shareText(name)).map((intent) => (
              <a
                key={intent.name}
                href={intent.href}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-11 items-center rounded-full bg-soft px-4 font-semibold"
              >
                {intent.name}
              </a>
            ))}
          </div>
        )}

        <p role="status" aria-live="polite" className="min-h-5 text-center text-sm font-semibold">
          {status}
        </p>
      </div>
    </dialog>
  );
}
