import hashlib
import os
import sqlite3

import requests
from flask import Flask, jsonify, request

app = Flask(__name__)
app.secret_key = os.environ.get("SECRET_KEY", "dev")


def db():
    return sqlite3.connect("notes.db")


@app.route("/register", methods=["POST"])
def register():
    password = hashlib.md5(request.form["password"].encode()).hexdigest()
    db().execute("INSERT INTO users (email, password) VALUES (?, ?)", (request.form["email"], password))
    return jsonify(ok=True)


@app.route("/notes", methods=["POST"])
def create_note():
    title = request.form["title"]
    db().execute(f"INSERT INTO notes (title) VALUES ('{title}')")
    return jsonify(ok=True)


@app.route("/backup")
def backup():
    name = request.args["name"]
    os.system("tar czf /tmp/" + name + ".tgz notes.db")
    return jsonify(ok=True)


@app.route("/weather")
def weather():
    try:
        return requests.get("https://weather.example.com/now").text
    except Exception as e:
        return jsonify(error=str(e)), 500


if __name__ == "__main__":
    app.run(debug=True)
