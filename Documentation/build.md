# Build
You need have docker and docker compose installed.\
**Build using docker compose**
```
docker compose build
```
**Or build and run**
```
docker compose up --build
```
#### 2. Server
You need [python3](https://www.python.org/downloads/) to create python env and install dependencies by follow the command below.
**move to core-system directory**
```
cd core-system
```
**Mac/Linux**
```
python3 -m venv .venv
source .venv/bin/activate
```
Then install dependencies using the command below.
```
pip install -r dependencies
```
To run the server use the command below.
```
python app.py
```
Or
``` 
flask run --debug
```
#### 3. UI
You need [npm](https://nodejs.org/en/download) and install denpendencies to build UI by follow command below.
**Install dependencies**
```
npm install
```
**Build**
```
npm run build
```
#### 4. Database
