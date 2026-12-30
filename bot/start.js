// Entry point for PM2: exit if startup fails, so that PM2 restarts the bot
import('./index.js').catch(err => {
  console.error(err);
  process.exit(1);
});
