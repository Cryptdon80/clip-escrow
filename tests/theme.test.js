const assert=require("assert");const fs=require("fs");const path=require("path");
const html=fs.readFileSync(path.join(__dirname,"..","index.html"),"utf8");
const css=fs.readFileSync(path.join(__dirname,"..","theme.css"),"utf8");
assert.ok(html.includes('id="themeBtn"'));assert.ok(html.includes("theme.css"));assert.ok(html.includes("theme.js"));
assert.ok(css.includes('html[data-theme="light"]'));assert.ok(css.includes("#0a1738"));
assert.ok(!css.includes("#0b3df0"));assert.ok(css.includes(".ic-sun"));assert.ok(css.includes(".ic-moon"));
console.log("clipescrow theme tests passed");
