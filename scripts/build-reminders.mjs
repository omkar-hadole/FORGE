import {build} from 'esbuild';
await build({entryPoints:['workers/reminders.ts'],bundle:true,minify:true,format:'iife',outfile:'public/reminders-worker.js',target:'es2020'});
