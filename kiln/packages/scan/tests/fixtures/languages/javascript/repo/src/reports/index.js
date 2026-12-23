const { read } = require("../io/read.js");
const data = require("./data.json");

exports.report = function (x) {
  return read(x) + data.a;
};
