const { exec } = require("child_process")
const crypto = require("crypto")

const AWS_SECRET_KEY = "AKIAIOSFODNN7EXAMPLE"

function runUserCommand(userInput) {
  exec("ls -la " + userInput, (err, stdout) => {
    console.log(stdout)
  })
}

function hashPassword(password) {
  return crypto.createHash("md5").update(password).digest("hex")
}

function evalUserExpression(expr) {
  return eval(expr)
}

module.exports = { runUserCommand, hashPassword, evalUserExpression, AWS_SECRET_KEY }
