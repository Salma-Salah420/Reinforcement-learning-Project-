import {useId, useRef} from 'react';
import {Camera, X} from 'lucide-react';

export default function SheratonReference({compact = false}: {compact?: boolean}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const title = useId();
  return <>
    <button className={compact ? 'site-photo-pin' : 'secondary-button'}
      aria-label="View Sheraton Cairo reference photo" title="Sheraton Cairo reference photo"
      onClick={() => dialog.current?.showModal()}>
      <Camera size={16}/>{!compact && 'Sheraton photo'}
    </button>
    <dialog ref={dialog} className="site-photo-dialog" aria-labelledby={title}>
      <header><h2 id={title}>Sheraton Cairo from Galaa Square</h2>
        <button aria-label="Close reference photo" onClick={() => dialog.current?.close()}><X size={20}/></button>
      </header>
      <figure>
        <img src="/references/sheraton-cairo.jpg" loading="lazy" width={960} height={907}
          alt="Street-level view of the two Sheraton Cairo towers, their balcony bands and the podium, photographed in 2011"/>
        <figcaption>10 May 2011 · Faris El-Gwely · <a href="https://commons.wikimedia.org/wiki/File:Sheraton_Cairo.JPG" target="_blank" rel="noreferrer">Wikimedia Commons</a> · <a href="https://creativecommons.org/licenses/by-sa/3.0/" target="_blank" rel="noreferrer">CC BY-SA 3.0</a></figcaption>
      </figure>
    </dialog>
  </>;
}
