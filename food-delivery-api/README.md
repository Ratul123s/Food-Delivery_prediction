# Food Delivery Time API

## Run in VS Code (Windows)
Needs Python 3.12 or newer.
1. Unzip, then File > Open Folder > `food-delivery-api`.
2. Terminal > New Terminal:

       python -m venv venv
       venv\Scripts\python -m pip install -r requirements.txt
       venv\Scripts\python -m uvicorn main:app --reload

3. Open http://127.0.0.1:8000 (API docs at /docs).

macOS/Linux: use `venv/bin/python` instead of `venv\Scripts\python`.

To use F5: Ctrl+Shift+P > Python: Select Interpreter > pick `venv`.

## Notes
- Keep `xgboost==3.4.1`. An older version loads the model but predicts wrong times.
- `standard_scaler.pkl` is kept but not used: the model was trained on unscaled values.
- Traffic is encoded Low=0, Medium=1, High=2, Jam=3. Check this against your notebook.
