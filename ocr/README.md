# Modely pro čtení textu

PP-OCRv5 rozpoznávače řádku textu z projektu [PaddleOCR](https://github.com/PaddlePaddle/PaddleOCR)
(licence Apache 2.0), převedené do ONNX ([xberg-io/paddleocr-onnx-models](https://huggingface.co/xberg-io/paddleocr-onnx-models)).

- `cjk.onnx` + `cjk.txt` – PP-OCRv5 mobile (japonština, čínština, angličtina); sha256 `bcb195e3463eb9e4…`
- `ko.onnx` + `ko.txt` – korejština; sha256 `322f140154c820fc…`

Běží v prohlížeči přes onnxruntime-web, nic se neposílá na server.
