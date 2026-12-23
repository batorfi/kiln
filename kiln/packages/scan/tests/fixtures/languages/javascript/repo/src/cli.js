#!/usr/bin/env node
const { report } = require("./reports");
const pad = require('left-pad');
const { read } = require("./io/read");

function run(args) {
  const name = args[0];
  const plugin = require(name);
  return report(pad(read(plugin), 4));
}

module.exports = { run };
