// 別スレッドでは立体を作るだけ。ゲームやカメラ、影や画面に貼る絵の置き場には触れない。
import { carve, type Carved, type Carving } from './actors';
import { fold } from './stack/poses';

self.onmessage = ({data}: MessageEvent<Carving>) => {
  const f = fold(carve(data));
  self.postMessage({ key:data.key, f } satisfies Carved, {
    transfer:[f.cells.buffer,f.runs.buffer,f.fine.buffer,f.start.buffer],
  });
};
