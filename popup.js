const button = document.querySelector("#collect");
const status = document.querySelector("#status");
const openLast = document.querySelector("#openLast");

const setStatus = (text, type = "") => {
  status.textContent = text;
  status.className = type;
};
const openPreview = () => chrome.runtime.sendMessage({ type: "OPEN_PREVIEW" });
const ensurePageBridge = async (tabId) => {
  try {
    return await chrome.tabs.sendMessage(tabId, { type: "ACTIVATE_PAGE_PREVIEW" });
  } catch (firstError) {
    await chrome.scripting.executeScript({
      target: { tabId },
      world: "MAIN",
      files: ["page-hook.js"]
    });
    await chrome.scripting.executeScript({
      target: { tabId },
      world: "ISOLATED",
      files: ["vendor/jszip.min.js", "shared/data-model.js", "shared/carousel-policy.js", "xlsx-export.js", "content.js"]
    });
    try {
      return await chrome.tabs.sendMessage(tabId, { type: "ACTIVATE_PAGE_PREVIEW" });
    } catch (secondError) {
      throw new Error(`无法连接当前页面：${secondError.message || firstError.message}`);
    }
  }
};

button.addEventListener("click", async () => {
  button.disabled = true;
  setStatus("正在读取当前页面的诊断数据…");
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !/^https:\/\/(sycm|market\.m|wangpu|siteadmin|isv-siteadmin)\./.test(tab.url || "")) {
      throw new Error("请在生意参谋装修诊断或关联淘宝装修页面中使用");
    }
    const result = await ensurePageBridge(tab.id);
    if (!result?.ok) throw new Error(result?.error || "采集失败");
    setStatus(result.mode === "sycm-entry"
      ? "页面按钮已加载，请点击左侧“使用插件查看数据”。"
      : "诊断小窗口工具已加载。", "success");
  } catch (error) {
    setStatus(error.message, "error");
  } finally {
    button.disabled = false;
  }
});
openLast.addEventListener("click", (event) => {
  event.preventDefault();
  openPreview();
});
