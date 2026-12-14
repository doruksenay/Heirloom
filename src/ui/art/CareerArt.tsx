import { careerPicture } from './careerArt';
import { Icon } from '../icons';

/**
 * A job's painted picture at a fixed size (the box is sized before the image loads, so lists never jump).
 * Falls back to the family picture, then the SVG briefcase (careerArt.ts). Decorative: the job title sits beside it.
 */
export function CareerArt({ jobId, size = 44 }: { jobId: string | null | undefined; size?: number }) {
  const pic = careerPicture(jobId);
  return (
    <span class={`career-art${pic ? '' : ' fallback'}`} style={{ width: `${size}px`, height: `${size}px` }} aria-hidden="true" data-art={pic?.source ?? 'svg'}>
      {pic ? (
        <img class="item-pic" src={pic.url} width={size} height={size} alt="" decoding="async" draggable={false} />
      ) : (
        <Icon name="briefcase" size={Math.round(size * 0.5)} />
      )}
    </span>
  );
}
