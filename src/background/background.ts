import { createChromeStorageAdapter, LicenseManager } from "../license/licenseManager.js";

const licenseManager = new LicenseManager({
  storage: createChromeStorageAdapter(),
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type === "TEXCLIP_LICENSE_STATUS") {
    Promise.all([licenseManager.validateIfNeeded(Boolean(message.force)), licenseManager.getDailyQuota()])
      .then(([validation, quota]) => sendResponse({ ok: true, validation, quota }))
      .catch((err) => sendResponse({ ok: false, error: String(err) }));
    return true;
  }

  if (message?.type === "TEXCLIP_LICENSE_ACTIVATE") {
    licenseManager
      .activate(String(message.key || ""), message.instanceName || "TeXClip Browser")
      .then((res) => sendResponse({ ok: res.ok, message: res.message, state: res.state }))
      .catch((err) => sendResponse({ ok: false, message: String(err) }));
    return true;
  }

  if (message?.type === "TEXCLIP_LICENSE_DEACTIVATE") {
    licenseManager
      .deactivate()
      .then((res) => sendResponse(res))
      .catch((err) => sendResponse({ ok: false, message: String(err) }));
    return true;
  }

  return false;
});
