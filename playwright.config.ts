import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
 testDir:'tests/e2e',timeout:90000,expect:{timeout:20000},fullyParallel:false,workers:1,retries:1,
 reporter:[['list'],['html',{open:'never'}]],
 use:{baseURL:process.env.BASE_URL||'http://127.0.0.1:5173',trace:'retain-on-failure',screenshot:'only-on-failure'},
 projects:[{name:'desktop-chromium',use:{...devices['Desktop Chrome']}},{name:'mobile-webkit',use:{...devices['iPhone 13'],viewport:{width:390,height:844}}}],
 webServer:process.env.BASE_URL?undefined:{command:'npm run dev:full',url:'http://127.0.0.1:5173',reuseExistingServer:false,timeout:120000}
});