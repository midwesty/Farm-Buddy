// Node only (tests): reads data/*.json into one FB_DATA object, the same way boot.js does in the browser.
var fs = require("fs"), path = require("path");
var dir = path.join(__dirname, "..", "data"), D = {};
var order = fs.readFileSync(path.join(__dirname, "boot.js"), "utf8").match(/var DATA = \[([^\]]*)\]/)[1].match(/"([^"]+)"/g).map(function (s) { return s.slice(1, -1); });
order.forEach(function (n) { Object.assign(D, JSON.parse(fs.readFileSync(path.join(dir, n + ".json"), "utf8"))); });
module.exports = D;
