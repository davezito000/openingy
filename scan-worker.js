// Heavy scanner work outside the main thread: finding the card in the picture and reading its text.
// The page stays responsive however slow the phone is. Messages: {id, fn, a} -> {id, r} | {id, e}
importScripts('vision.js');
const V = self.Vision, models = {};
const F = {
  live:({im, s}) => [V.live(im, s)],
  card:({im, cam, quad, W, H, own}) => { const r = V.card(im, cam, quad, W, H, own); return r ? [r, [r.im.d.buffer]] : [null]; },
  measure:({im, quad, cam, o}) => { const r = V.measure(im, quad, cam, o); return [r, [r.c.d.buffer]]; },
  text:({im, sk}) => [V.text(im, sk)],
  shapes:({im, refs, o}) => [V.shapes(im, refs, o)],
  load:async ({k, ort:url}) => {
    if (!self.ort) importScripts(url + 'ort.wasm.min.js');
    ort.env.wasm.wasmPaths = url; ort.env.wasm.numThreads = 1;
    models[k] = models[k] || (async () => {
      const [sess, txt] = await Promise.all([ort.InferenceSession.create(`ocr/${k}.onnx`, {executionProviders:['wasm']}), fetch(`ocr/${k}.txt`).then(r => r.text())]);
      return {sess, dict:V.dict(txt)};
    })().catch(e => { delete models[k]; throw e; });
    await models[k]; return [true];
  },
  read:async ({k, f, tw, th}) => { const P = await models[k], out = await P.sess.run({[P.sess.inputNames[0]]:new ort.Tensor('float32', f, [1, 3, th, tw])}), o = out[P.sess.outputNames[0]]; return [V.ctc(o.data, o.dims, P.dict)]; },
};
onmessage = async e => { const {id, fn, a} = e.data; try { const [r, move] = await F[fn](a); postMessage({id, r}, move || []); } catch (x) { postMessage({id, e:String(x && x.message || x)}); } };
