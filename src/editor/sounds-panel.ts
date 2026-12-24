// The sounds and the music of the screenpack: each menu sound (and any other the root file names)
// with the file it plays, a play button, and a choice among the sound files of the folder or one
// added from the computer; then the menu music, its file, volume and the point its loop starts at.
import { t } from "../i18n/i18n.ts";
import { asObject, getAt } from "../model/edit-path.ts";
import { fileControl, note, numberControl } from "./controls.ts";
import { type FormContext, addAndPoint, setValue } from "./form-context.ts";

export interface SoundsPanelOptions extends FormContext {
  /** Plays a sound file's bytes; the page's own by default, injectable for testing. */
  play?: (bytes: Uint8Array) => Promise<PlayReport | undefined> | undefined;
}

const SOUND_NAMES: Record<string, string> = {
  move: "Cursor moves",
  confirm: "Choice confirmed",
  cancel: "Choice cancelled",
  error: "Error",
};

export interface PlayReport {
  /** The length of the decoded sound, in seconds. */
  duration: number;
  /** The audio context's own clock when the sound ended: it only moves if the sound really played. */
  contextTime: number;
}

let audioContext: AudioContext | undefined;
let playing: AudioBufferSourceNode | undefined;

/** Plays a sound from its bytes through the page's audio context, stopping the one that was playing; resolves when it ends. */
export async function playInPage(bytes: Uint8Array): Promise<PlayReport> {
  audioContext ??= new AudioContext();
  const context = audioContext;
  playing?.stop();
  if (context.state === "suspended") {
    await context.resume();
  }
  const buffer = await context.decodeAudioData(bytes.slice().buffer);
  const source = context.createBufferSource();
  source.buffer = buffer;
  source.connect(context.destination);
  playing = source;
  return new Promise((resolve) => {
    source.addEventListener(
      "ended",
      () =>
        resolve({
          duration: buffer.duration,
          contextTime: context.currentTime,
        }),
      { once: true },
    );
    source.start();
  });
}

function playButton(
  label: string,
  play: () => Promise<PlayReport | undefined> | undefined,
): HTMLElement {
  const button = document.createElement("wuik-button");
  button.setAttribute("variant", "ghost");
  button.dataset.action = "play-sound";
  button.textContent = t("sounds.play", "Play");
  button.setAttribute(
    "aria-label",
    t("sounds.playNamed", "Play: {{name}}", { name: label }),
  );
  // The button says what happened, for anyone who looks: playing, then ended with the length of the sound and the audio clock.
  button.addEventListener("click", () => {
    button.dataset.state = "playing";
    void Promise.resolve(play())
      .then((report) => {
        button.dataset.state = "ended";
        if (report !== undefined && report !== null) {
          button.dataset.duration = report.duration.toFixed(3);
          button.dataset.contextTime = report.contextTime.toFixed(3);
        }
      })
      .catch(() => {
        button.dataset.state = "error";
      });
  });
  return button;
}

function row(
  options: SoundsPanelOptions,
  key: string,
  label: string,
  path: string[],
  file: string,
): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = "sounds__row";
  wrap.append(
    fileControl(
      key,
      label,
      "sound",
      file,
      options.files(),
      (value) => setValue(options, path, value),
      (picked) => {
        void addAndPoint(options, "sound", picked, path);
      },
    ),
    playButton(label, () => {
      const bytes = options.files()[file];
      return bytes === undefined
        ? undefined
        : (options.play ?? playInPage)(bytes);
    }),
  );
  return wrap;
}

export function renderSoundsPanel(
  root: HTMLElement,
  options: SoundsPanelOptions,
): void {
  root.replaceChildren();
  const sounds =
    asObject<Record<string, string>>(getAt(options.model, ["sounds"])) ?? {};
  const heading = document.createElement("h3");
  heading.className = "sounds__heading";
  heading.textContent = t("sounds.heading", "Menu sounds");
  root.appendChild(heading);
  const names = [
    ...new Set([...Object.keys(SOUND_NAMES), ...Object.keys(sounds)]),
  ];
  for (const name of names) {
    const label = t(`sounds.name.${name}`, SOUND_NAMES[name] ?? name);
    root.appendChild(
      row(
        options,
        `sound.${name}`,
        label,
        ["sounds", name],
        String(sounds[name] ?? ""),
      ),
    );
  }
  const music = asObject<{
    file?: string;
    volume?: number | null;
    loopStartMs?: number;
  }>(getAt(options.model, ["music"]));
  const musicHeading = document.createElement("h3");
  musicHeading.className = "sounds__heading";
  musicHeading.textContent = t("sounds.musicHeading", "Menu music");
  root.appendChild(musicHeading);
  if (music === undefined) {
    root.appendChild(
      note(t("sounds.noMusic", "This screenpack plays no music in its menus.")),
    );
    return;
  }
  root.append(
    row(
      options,
      "music.file",
      t("sounds.musicFile", "Music file"),
      ["music", "file"],
      String(music.file ?? ""),
    ),
    numberControl(
      "music.volume",
      t("sounds.volume", "Volume (0 to 1)"),
      music.volume ?? 1,
      (value) =>
        setValue(
          options,
          ["music", "volume"],
          value === null || value >= 1 ? undefined : Math.max(0, value),
        ),
    ),
    numberControl(
      "music.loopStartMs",
      t("sounds.loopStart", "Loop starts at (ms)"),
      Number(music.loopStartMs ?? 0),
      (value) => setValue(options, ["music", "loopStartMs"], value ?? 0),
      { integer: true },
    ),
  );
}
