// PM2 settings. Start with: pm2 start ecosystem.config.cjs
module.exports = {
  apps: [{
    name: 'edtwitch-bot',
    script: 'start.js',
    cwd: __dirname,                  // token.json and commands.json live here
    instances: 1,                    // a second copy would answer every command twice
    exec_mode: 'fork',
    autorestart: true,
    exp_backoff_restart_delay: 1000, // wait longer after each crash, e.g. while the internet is down
    time: true                       // timestamps in the logs
  }]
};
