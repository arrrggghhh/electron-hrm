// @flow
// @format

const $ = require("jquery");
const Color = require("color");
const fs = require("fs");
const path = require("path");
const os = require("os");

const HR_GREEN = 100;
const HR_RED = 120;

const logDir = path.join(os.homedir(), ".hrm");
fs.mkdirSync(logDir, { recursive: true });

let logStream = null;

function logTimestamp(): string {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

function logHr(hr: number): void {
  if (logStream) {
    logStream.write(JSON.stringify({ t: logTimestamp(), hr }) + "\n");
  }
}

function setText(text: string, color: Color): void {
  $("#content").html(
    '<span id="hrtext" class="hrtext_class">' + text + "</span>"
  );
  $("#hrtext").css({ color: color.hsl().string() });
}

function renderHeartRate(hr: number): void {
  let ratio = (hr - HR_GREEN) / (HR_RED - HR_GREEN);
  if (ratio > 1) {
    ratio = 1;
  }
  if (ratio < 0) {
    ratio = 0;
  }
  const color = Color("palegreen").mix(Color("#FF4500"), ratio);
  setText("" + hr, color);
}

async function startup(): Promise<void> {
  async function onClick(event) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const filename = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(
      now.getDate()
    )}_${pad(now.getHours())}${pad(now.getMinutes())}${pad(
      now.getSeconds()
    )}.jsonl`;
    logStream = fs.createWriteStream(path.join(logDir, filename), {
      flags: "a",
    });

    setText("...", Color("#708090"));
    const device = await navigator.bluetooth.requestDevice({
      filters: [{ services: ["heart_rate"] }],
    });

    async function connect(): Promise<void> {
      setText("--", Color("#708090"));
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService("heart_rate");
      const char = await service.getCharacteristic("heart_rate_measurement");
      char.addEventListener("characteristicvaluechanged", (event): void => {
        // This offset is magical and can change if a different Bluetooth stack
        // is in use. For example with with npm node-web-bluetooth module the
        // offset is 13 for me.
        const hr = event.target.value.getUint8(1);
        renderHeartRate(hr);
        logHr(hr);
      });
      await char.startNotifications();
    }

    device.addEventListener("gattserverdisconnected", () => {
      logHr(0);
      connect();
    });
    connect();
  }

  $("#init_button").click((event) => onClick(event));
}

window.addEventListener("beforeunload", () => {
  if (logStream) {
    logHr(0);
    logStream.end();
    logStream = null;
  }
});

startup();
