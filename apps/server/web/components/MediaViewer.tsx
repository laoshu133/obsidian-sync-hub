import { rawFileUrl } from '../attachments';
import { fileName } from '../paths';

export default function MediaViewer({ filePath }: { filePath: string }) {
  const url = rawFileUrl(filePath);
  return <div className="image-viewer">{/\.(mp3|wav|ogg|m4a)$/i.test(filePath)
    ? <audio src={url} controls aria-label={fileName(filePath)} />
    : <video src={url} controls playsInline aria-label={fileName(filePath)} />}</div>;
}
