// The iPhone test page is the same file the hub serves to Android phones. iPhones open it from
// GitHub Pages (docs/phone/), which gives it proper https so Safari allows the camera and mic.
const fs = require('fs');
const path = require('path');
const root = path.join(__dirname, '..');
fs.mkdirSync(path.join(root, 'docs', 'phone'), { recursive: true });
fs.copyFileSync(path.join(root, 'electron', 'phone-web', 'index.html'), path.join(root, 'docs', 'phone', 'index.html'));
