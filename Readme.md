# Money Journey

A personal finance goal tracker. See all your investments, who's contributing what, and whether your nominee paperwork is in order — all data stays on **your own device**, nothing is sent anywhere.

---

## 🛠️ Tools Needed

The only tool you need to install is **Docker Desktop**. It packages everything the app needs — no manual setup of Node.js, databases, or anything else.

### Download Docker Desktop

| Your computer | Download link |
|---------------|--------------|
| Windows | https://docs.docker.com/desktop/install/windows-install/ |
| Mac | https://docs.docker.com/desktop/install/mac-install/ |
| Linux | https://docs.docker.com/desktop/install/linux-install/ |

### Install Docker Desktop

1. Download the installer for your OS from the link above
2. Run the installer and follow the on-screen instructions
3. Restart your computer if prompted

### Start Docker Desktop

> ⚠️ **You must do this before running any commands below — skipping this step is the most common cause of errors.**

1. Search for **Docker Desktop** in your Start menu (Windows) or Applications (Mac) and open it
2. Wait for it to fully start — this can take **30–60 seconds**
3. Look at the bottom-left corner of the Docker Desktop window — it should say **"Docker Desktop is running"**

Once you see that message, Docker is ready and you can continue.

---

## Step 1 — Get the Code

**Option A — If you have Git installed:**
```bash
git clone https://github.com/Sandeep3005/money-journey.git
cd money-journey
```

**Option B — Download as ZIP:**
1. Go to the [GitHub repository page](https://github.com/Sandeep3005/money-journey)
2. Click the green **Code** button → **Download ZIP**
3. Unzip the folder somewhere on your computer
4. Open a terminal and navigate into that folder

---

## Step 2 — Start the App

Make sure **Docker Desktop is running** (see above), then in your terminal inside the `money-journey` folder run:

```bash
docker compose up --build
```

This will:
- Download the required software (first time only — takes 2–5 minutes)
- Build and start the app

You'll know it's ready when you see:
```
app  | Server running on port 3000
```

---

## Step 3 — Open the App

Open your browser and go to:

```
http://localhost:3000
```

The first time you open it, you'll be taken through a **setup screen** to create your contributors and their PINs.

---

## Stopping and Restarting

**To stop:** Press `Ctrl + C` in the terminal where it's running.

**To start again** (your data is preserved):
```bash
docker compose up
```
(No `--build` needed after the first time — it starts instantly.)

---

## Where Is My Data Stored?

All your data is saved in a file on your computer:

```
money-journey/data/money-journey-v2.db
```

This file is **never uploaded anywhere**. To back up your data, simply copy this file somewhere safe.

---

## Troubleshooting

**"Cannot find pipe / Docker not running" error**

This means Docker Desktop is not running. Open Docker Desktop, wait for it to say **"Docker Desktop is running"** in the bottom-left corner, then try again.

**Port 3000 already in use**

Edit `docker-compose.yml` and change `"3000:3000"` to `"3001:3000"`, then access the app at `http://localhost:3001`.

**App won't start / strange errors**

Try a clean rebuild:
```bash
docker compose down
docker compose up --build
```
