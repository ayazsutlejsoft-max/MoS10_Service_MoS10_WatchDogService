// // monitor-formatted.js
// // Rewritten logging module to match Ayaz's exact formatted style.
// // Requires: config.json as before, nodemailer, Node.js (windows environment with powershell & sc)

// const fs = require('fs');
// const path = require('path');
// const { exec } = require('child_process');
// const nodemailer = require('nodemailer');

// // ------------------- LOAD CONFIG -------------------
// function loadConfig() {
//   try {
//     const exeDir = path.dirname(process.execPath || process.argv[1]);
//     const configPath = path.join(exeDir, 'config.json');

//     if (!fs.existsSync(configPath)) {
//       console.error('❌ config.json not found near executable.');
//       process.exit(1);
//     }

//     return JSON.parse(fs.readFileSync(configPath, 'utf8'));
//   } catch (err) {
//     console.error('❌ Error reading config.json:', err.message);
//     process.exit(1);
//   }
// }

// const config = loadConfig();

// // ------------------- EMAIL CONFIG -------------------
// const transporter = nodemailer.createTransport({
//   host: config.smtp.host,
//   port: config.smtp.port,
//   auth: {
//     user: config.smtp.user,
//     pass: config.smtp.pass,
//   },
// });

// const logDir = config.paths.logDir || 'C:\\logs';
// if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

// function getLogFilePath() {
//   const today = new Date();
//   const yyyy = today.getFullYear();
//   const mm = String(today.getMonth() + 1).padStart(2, '0');
//   const dd = String(today.getDate()).padStart(2, '0');
//   const fileName = `WatchDog_${yyyy}-${mm}-${dd}.log`;
//   return path.join(logDir, fileName);
// }

// let logFile = getLogFilePath();
// setInterval(() => { logFile = getLogFilePath(); }, 60 * 60 * 1000);

// // ------------------- GLOBAL CONFIG -------------------
// const queueFilePath = config.paths.queueFilePath;
// const baseDir = config.paths.iisLogDir;
// const SERVICE_NAME = config.service.name;
// const EMAIL_USER = config.email.to;
// const THRESHOLD = config.thresholds.queue;
// const CHECK_INTERVAL_MS = config.thresholds.checkIntervalMs;
// const RECHECK_INTERVAL_MS = config.thresholds.recheckIntervalMs;
// const MAX_RECHECK_ATTEMPTS = config.thresholds.maxRecheckAttempts;
// const appPoolName = config.service.appPoolName;

// // Formatting column widths (Option A)
// const COL_WIDTHS = {
//   serviceName: 26,
//   status: 12,
//   cpu: 10,
//   threads: 10,
//   memory: 12,
// };
// const GAP = 3;
// const NUM_COLS = 5;
// const TOTAL_WIDTH = COL_WIDTHS.serviceName + COL_WIDTHS.status + COL_WIDTHS.cpu + COL_WIDTHS.threads + COL_WIDTHS.memory + GAP * (NUM_COLS - 1);

// // Helper formatting functions
// function repeatChar(ch, n) {
//   return ch.repeat(Math.max(0, n));
// }

// function centerText(text, width) {
//   text = String(text || '');
//   if (text.length >= width) return text.slice(0, width);
//   const space = width - text.length;
//   const left = Math.floor(space / 2);
//   const right = space - left;
//   return repeatChar(' ', left) + text + repeatChar(' ', right);
// }

// function padRight(text, width) {
//   text = String(text || '');
//   if (text.length >= width) return text.slice(0, width);
//   return text + repeatChar(' ', width - text.length);
// }

// function padLeft(text, width) {
//   text = String(text || '');
//   if (text.length >= width) return text.slice(0, width);
//   return repeatChar(' ', width - text.length) + text;
// }

// function formatServiceRow({ name, status, cpu, threads, memory }) {
//   const parts = [];
//   parts.push(padRight(name || '', COL_WIDTHS.serviceName));
//   parts.push(repeatChar(' ', GAP));
//   parts.push(padRight(status || '', COL_WIDTHS.status));
//   parts.push(repeatChar(' ', GAP));
//   parts.push(padLeft(cpu !== undefined && cpu !== null ? cpu : '', COL_WIDTHS.cpu));
//   parts.push(repeatChar(' ', GAP));
//   parts.push(padLeft(threads !== undefined && threads !== null ? threads : '', COL_WIDTHS.threads));
//   parts.push(repeatChar(' ', GAP));
//   parts.push(padLeft(memory || '', COL_WIDTHS.memory));
//   return parts.join('');
// }

// function appendAndConsole(text) {
//   fs.appendFileSync(logFile, text);
//   console.log(text.trimEnd());
// }

// // Sleep helper for synchronous rechecks
// function sleep(ms) {
//   return new Promise(resolve => setTimeout(resolve, ms));
// }

// // ------------------- PROCESS INFO -------------------
// // Returns { name, status, cpu, threads, memory }
// function getProcessInfo(processName, displayName) {
//   return new Promise(resolve => {
//     // Powershell outputs JSON with CPU, Threads, MemMB (rounded)
//     const ps = `powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -Name ${processName} -ErrorAction SilentlyContinue | Select-Object @{Name='CPU';Expression={[math]::Round($_.CPU,4)}}, @{Name='Threads';Expression={$_.Threads.Count}}, @{Name='MemMB';Expression={[math]::Round($_.WorkingSet64/1MB,0)}} | ConvertTo-Json -Compress"`;

//     exec(ps, { windowsHide: true, timeout: 10_000 }, (error, stdout, stderr) => {
//       if (error || stderr) {
//         // If a powershell error occurred, mark ERROR (but keep the display name)
//         resolve({
//           name: displayName,
//           status: 'ERROR',
//           cpu: '',
//           threads: '',
//           memory: '',
//         });
//         return;
//       }

//       const out = (stdout || '').trim();
//       if (!out) {
//         resolve({
//           name: displayName,
//           status: 'NOT RUNNING',
//           cpu: '',
//           threads: '',
//           memory: '',
//         });
//         return;
//       }

//       try {
//         const data = JSON.parse(out);
//         // When ConvertTo-Json outputs an array vs single object, handle both.
//         const proc = Array.isArray(data) ? data[0] : data;
//         const cpu = (proc && (proc.CPU !== null && proc.CPU !== undefined)) ? String(proc.CPU) : '';
//         const threads = (proc && (proc.Threads !== null && proc.Threads !== undefined)) ? String(proc.Threads) : '';
//         const memory = (proc && (proc.MemMB !== null && proc.MemMB !== undefined)) ? `${proc.MemMB} MB` : '';
//         resolve({
//           name: displayName,
//           status: 'RUNNING',
//           cpu,
//           threads,
//           memory,
//         });
//       } catch (e) {
//         // parsing failed
//         resolve({
//           name: displayName,
//           status: 'ERROR',
//           cpu: '',
//           threads: '',
//           memory: '',
//         });
//       }
//     });
//   });
// }

// // ------------------- IIS LOG CHECK -------------------
// async function IISLogCheck() {
//   try {
//     if (!fs.existsSync(baseDir)) {
//       return { file: null, totalRequests: 0, statusCounts: {}, warningHighApi: false, note: `IIS base dir not found: ${baseDir}` };
//     }

//     const folders = fs.readdirSync(baseDir)
//       .map(name => {
//         const fullPath = path.join(baseDir, name);
//         try {
//           const stat = fs.statSync(fullPath);
//           return stat.isDirectory() ? { name, time: stat.mtime } : null;
//         } catch {
//           return null;
//         }
//       })
//       .filter(Boolean)
//       .sort((a, b) => b.time - a.time);

//     if (!folders.length) {
//       return { file: null, totalRequests: 0, statusCounts: {}, warningHighApi: false, note: `No IIS subfolders found in ${baseDir}` };
//     }

//     const latestFolder = path.join(baseDir, folders[0].name);
//     const files = fs.readdirSync(latestFolder)
//       .filter(f => f.endsWith('.log') || f.endsWith('.txt'))
//       .map(name => {
//         const fullPath = path.join(latestFolder, name);
//         const stat = fs.statSync(fullPath);
//         return { name, time: stat.mtime, fullPath };
//       })
//       .sort((a, b) => b.time - a.time);

//     if (!files.length) {
//       return { file: null, totalRequests: 0, statusCounts: {}, warningHighApi: false, note: `No log files found in ${latestFolder}` };
//     }

//     const latest = files[0];
//     const content = fs.readFileSync(latest.fullPath, 'utf-8');
//     const lines = content.split('\n').filter(line => line && !line.startsWith('#'));

//     let totalRequests = 0;
//     const statusCounts = {};
//     for (const line of lines) {
//       const parts = line.trim().split(/\s+/);
//       // sc-status usually appears near the end; we use last-4 as earlier
//       const status = parts[parts.length - 4];
//       if (!isNaN(Number(status))) {
//         totalRequests++;
//         statusCounts[status] = (statusCounts[status] || 0) + 1;
//       }
//     }

//     const warningHighApi = totalRequests > 100;
//     return { file: latest.name, totalRequests, statusCounts, warningHighApi, note: null };
//   } catch (err) {
//     return { file: null, totalRequests: 0, statusCounts: {}, warningHighApi: false, note: `IISLogCheck error: ${err.message}` };
//   }
// }

// // ------------------- QUEUE & RECHECKS -------------------
// let RECHECK_ATTEMPTS_LOG = []; // stored for the current logStatus run
// let SERVICE_RESTART_LOG = null; // details if restart happened in this cycle

// async function performRechecksAndMaybeRestart(initialValues) {
//   // initialValues: { regQueue, totalQueue, threadCount }
//   RECHECK_ATTEMPTS_LOG = [];
//   SERVICE_RESTART_LOG = null;

//   for (let attempt = 1; attempt <= MAX_RECHECK_ATTEMPTS; attempt++) {
//     // Wait RECHECK_INTERVAL_MS between attempts except first = immediate check after scheduled delay by caller (we simulate immediate)
//     if (attempt > 1) await sleep(RECHECK_INTERVAL_MS); 

//     // read queue file fresh
//     if (!fs.existsSync(queueFilePath)) {
//       RECHECK_ATTEMPTS_LOG.push({
//         attempt,
//         register: null,
//         total: null,
//         threads: null,
//         note: 'QueueTraceFile missing',
//       });
//       break;
//     }

//     const content = fs.readFileSync(queueFilePath, 'utf-8');
//     const regex = /Total Register Queue Size\s*=\s*(\d+).*?Total Queue Size\s*=\s*(\d+).*?Total current process thread count\s*=\s*(\d+)/gis;
//     let match, lastMatch = null;
//     while ((match = regex.exec(content)) !== null) lastMatch = match;

//     if (!lastMatch) {
//       RECHECK_ATTEMPTS_LOG.push({
//         attempt,
//         register: null,
//         total: null,
//         threads: null,
//         note: 'No valid data found',
//       });
//       continue;
//     }

//     const regQueue = parseInt(lastMatch[1], 10);
//     const totalQueue = parseInt(lastMatch[2], 10);
//     const threadCount = parseInt(lastMatch[3], 10);

//     RECHECK_ATTEMPTS_LOG.push({
//       attempt,
//       register: regQueue,
//       total: totalQueue,
//       threads: threadCount,
//       note: (regQueue > THRESHOLD || totalQueue > THRESHOLD || threadCount > THRESHOLD) ? 'Values still high' : 'Normalized',
//     });

//     if (!(regQueue > THRESHOLD || totalQueue > THRESHOLD || threadCount > THRESHOLD)) {
//       // normalized - stop rechecks
//       break;
//     }

//     // If last attempt and still high -> restart
//     if (attempt === MAX_RECHECK_ATTEMPTS) {
//       // restart service synchronously
//       const restartDetails = await restartService(SERVICE_NAME);
//       SERVICE_RESTART_LOG = restartDetails;
//     }
//   }
// }

// // checkQueueFile now returns parsed current values and may perform rechecks
// async function checkQueueFile() {
//   if (!fs.existsSync(queueFilePath)) {
//     return { found: false, note: `QueueTraceFile not found at ${queueFilePath}` };
//   }

//   const content = fs.readFileSync(queueFilePath, 'utf-8');
//   const regex = /Total Register Queue Size\s*=\s*(\d+).*?Total Queue Size\s*=\s*(\d+).*?Total current process thread count\s*=\s*(\d+)/gis;
//   let match, lastMatch = null;
//   while ((match = regex.exec(content)) !== null) lastMatch = match;

//   if (!lastMatch) {
//     return { found: true, regQueue: null, totalQueue: null, threadCount: null, note: 'No valid queue data found' };
//   }

//   const regQueue = parseInt(lastMatch[1], 10);
//   const totalQueue = parseInt(lastMatch[2], 10);
//   const threadCount = parseInt(lastMatch[3], 10);

//   // If threshold exceeded -> perform rechecks synchronously (so they appear in same log cycle)
//   if (regQueue > THRESHOLD || totalQueue > THRESHOLD || threadCount > THRESHOLD) {
//     // schedule immediate rechecks (perform synchronously)
//     await performRechecksAndMaybeRestart({ regQueue, totalQueue, threadCount });
//   } else {
//     // If nothing to do, clear previous recheck logs (since Option A we still print "No rechecks this cycle")
//     RECHECK_ATTEMPTS_LOG = [];
//     SERVICE_RESTART_LOG = null;
//   }

//   return { found: true, regQueue, totalQueue, threadCount, note: null };
// }

// // ------------------- SERVICE RESTART -------------------
// // returns details object for log
// function restartService(serviceName) {
//   return new Promise(resolve => {
//     const now = new Date().toLocaleString('en-IN', { hour12: true });
//     const result = { action: `Restarting Windows Service "${serviceName}"`, steps: [] };

//     exec(`sc stop ${serviceName}`, { timeout: 20_000 }, (err, stdout, stderr) => {
//       const t1 = new Date().toLocaleString('en-IN', { hour12: true });
//       if (err || stderr) {
//         result.steps.push({ time: t1, status: 'FAILED_STOP', output: err?.message || stderr });
//         // still attempt start? No, stop failed. Return.
//         resolve(result);
//         return;
//       }

//       result.steps.push({ time: t1, status: 'STOPPED', output: stdout });

//       // wait 5 seconds then start
//       setTimeout(() => {
//         exec(`sc start ${serviceName}`, { timeout: 20_000 }, (startErr, startOut, startErrOut) => {
//           const t2 = new Date().toLocaleString('en-IN', { hour12: true });
//           if (startErr || startErrOut) {
//             result.steps.push({ time: t2, status: 'FAILED_START', output: startErr?.message || startErrOut });
//             resolve(result);
//             return;
//           }
//           result.steps.push({ time: t2, status: 'STARTED', output: startOut });

//           // Send email alert after restart
//           sendEmailAlert(serviceName, 'QueueTraceFile threshold exceeded after multiple rechecks.', 'Service Restart');

//           resolve(result);
//         });
//       }, 5000);
//     });
//   });
// }

// // ------------------- MYSQL USAGE -------------------
// function checkMySQLUsage(attempt = 1) {
//   return new Promise(resolve => {
//     const psCommand = `powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -Name mysqld -ErrorAction SilentlyContinue | Select-Object CPU, PM, @{Name='CPUPercent';Expression={[math]::Round(($_.CPU / (Get-Date - $_.StartTime).TotalSeconds)*100,2)}}, @{Name='MemPercent';Expression={[math]::Round(($_.WorkingSet64 / (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory)*100,2)}} | ConvertTo-Json -Compress"`;

//     exec(psCommand, { timeout: 10000 }, (error, stdout, stderr) => {
//       const now = new Date().toLocaleString('en-IN', { hour12: true });

//       if (error || stderr || !stdout.trim()) {
//         resolve({ cpu: null, mem: null, ok: false, note: `Failed to get MySQL process stats: ${error?.message || stderr}` });
//         return;
//       }

//       try {
//         const data = JSON.parse(stdout.trim());
//         const proc = Array.isArray(data) ? data[0] : data;
//         const cpuPercent = proc?.CPUPercent ?? 0;
//         const memPercent = proc?.MemPercent ?? 0;
//         const ok = true;
//         // If high usage then maybe recheck and send email (we'll follow your logic: 3 attempts)
//         if ((cpuPercent >= 95 || memPercent >= 95) && attempt < 3) {
//           setTimeout(() => {
//             resolve(checkMySQLUsage(attempt + 1));
//           }, 10_000);
//           return;
//         }

//         if (cpuPercent >= 95 || memPercent >= 95) {
//           // send email
//           sendEmailAlert('MySQL', `High CPU/Memory usage detected — CPU ${cpuPercent}%, Memory ${memPercent}%`, 'MYSQL Space Alert');
//         }

//         resolve({ cpu: cpuPercent, mem: memPercent, ok: true, note: null });
//       } catch (parseErr) {
//         resolve({ cpu: null, mem: null, ok: false, note: `Error parsing MySQL JSON: ${parseErr.message}` });
//       }
//     });
//   });
// }

// // ------------------- EMAIL SENDER -------------------
// function sendEmailAlert(serviceName, reason = '', subjects = '') {
//   const now = new Date().toLocaleString('en-IN', { hour12: true });
//   const subject = `${subjects || 'Alert'}`;
//   const body = `
//     <h3>${subjects || 'Alert'}</h3>
//     <p><b>Service:</b> ${serviceName}</p>
//     <p><b>Time:</b> ${now}</p>
//     <p><b>Reason:</b> ${reason || 'Threshold exceeded.'}</p>
//   `;

//   const mailOptions = {
//     from: `"System Monitor" <${EMAIL_USER}>`,
//     to: EMAIL_USER,
//     subject,
//     html: body,
//   };

//   transporter.sendMail(mailOptions, (error, info) => {
//     const logMsg = error
//       ? `❌ Failed to send email alert: ${error.message}\n`
//       : `📧 Email alert sent successfully: ${info.response}\n`;
//     fs.appendFileSync(logFile, logMsg);
//     console.log(logMsg.trim());
//   });
// }

// // ------------------- MAIN FUNCTION -------------------
// async function logStatus() {
//   // Prepare formatted sections
//   const now = new Date();
//   const timestamp = now.toLocaleString('en-IN', { hour12: true });
//   const sep = repeatChar('=', TOTAL_WIDTH) + '\n';
//   const dashSep = repeatChar('-', TOTAL_WIDTH) + '\n';

//   // Title blocks (centered)
//   const titleService = centerText('SERVICE STATUS SUMMARY', TOTAL_WIDTH);
//   const titleQueue = centerText('QUEUE MONITOR', TOTAL_WIDTH);
//   const titleIIS = centerText('IIS LOG SUMMARY', TOTAL_WIDTH);
//   const titleSys = centerText('IIS / SYSTEM CHECK SUMMARY', TOTAL_WIDTH);
//   const titleRecheck = centerText('RECHECK STATUS (THREAD / QUEUE MONITOR)', TOTAL_WIDTH);
//   const titleRestart = centerText('SERVICE RESTART ACTION', TOTAL_WIDTH);

//   // Header: append top separator and timestamp block
//   appendAndConsole(sep);
//   appendAndConsole(centerText('', TOTAL_WIDTH) + '\n'); // blank centered line (keeps layout same as sample)
//   appendAndConsole(titleService + '\n');
//   appendAndConsole(sep);

//   // 1) SERVICE STATUS SUMMARY
//   // Compose header row for table
//   const headerRow = [
//     padRight('Service Name', COL_WIDTHS.serviceName),
//     repeatChar(' ', GAP),
//     padRight('Status', COL_WIDTHS.status),
//     repeatChar(' ', GAP),
//     padLeft('CPU', COL_WIDTHS.cpu),
//     repeatChar(' ', GAP),
//     padLeft('Threads', COL_WIDTHS.threads),
//     repeatChar(' ', GAP),
//     padLeft('Memory', COL_WIDTHS.memory),
//   ].join('');
//   appendAndConsole(headerRow + '\n');

//   appendAndConsole((repeatChar('-', COL_WIDTHS.serviceName) + repeatChar(' ', GAP) + repeatChar('-', COL_WIDTHS.status) + repeatChar(' ', GAP) + repeatChar('-', COL_WIDTHS.cpu) + repeatChar(' ', GAP) + repeatChar('-', COL_WIDTHS.threads) + repeatChar(' ', GAP) + repeatChar('-', COL_WIDTHS.memory)) + '\n');

//   // processes list
//   const processes = [
//     { name: 'BarCommandAPI.exe', procName: 'BarCommandAPI' },
//     { name: 'PMSAdapterAPI.exe', procName: 'PMSAdapterAPI' },
//     { name: 'mysqld.exe', procName: 'mysqld' },
//     { name: 'Mos10_AlarmService.exe', procName: 'Mos10_AlarmService' },
//     { name: 'Mos10_RefillAdapter.exe', procName: 'Mos10_RefillAdapter' },
//     { name: 'MMSReportGenerator.exe', procName: 'MMSReportGenerator' },
//   ];

//   // Gather process info concurrently
//   const procPromises = processes.map(p => getProcessInfo(p.procName, p.name));
//   const procInfos = await Promise.all(procPromises);

//   // Print each process row
//   for (const info of procInfos) {
//     appendAndConsole(formatServiceRow({
//       name: info.name,
//       status: info.status,
//       cpu: info.cpu,
//       threads: info.threads,
//       memory: info.memory,
//     }) + '\n');
//   }

//   appendAndConsole('\n');

//   // 2) QUEUE MONITOR (always print)
//   appendAndConsole(sep);
//   appendAndConsole(titleQueue + '\n');
//   appendAndConsole(sep);

//   const queueResult = await checkQueueFile();
//   if (!queueResult.found) {
//     appendAndConsole(`Total Register Queue Size : N/A\n`);
//     appendAndConsole(`Total Queue Size          : N/A\n`);
//     appendAndConsole(`Current Process Threads   : N/A\n`);
//     appendAndConsole(`\nWARNING: QueueTraceFile not found at ${queueFilePath}\n\n`);
//   } else {
//     appendAndConsole(`Total Register Queue Size : ${queueResult.regQueue !== null ? queueResult.regQueue : 'N/A'}\n`);
//     appendAndConsole(`Total Queue Size          : ${queueResult.totalQueue !== null ? queueResult.totalQueue : 'N/A'}\n`);
//     appendAndConsole(`Current Process Threads   : ${queueResult.threadCount !== null ? queueResult.threadCount : 'N/A'}\n\n`);
//     if (queueResult.regQueue > THRESHOLD || queueResult.totalQueue > THRESHOLD || queueResult.threadCount > THRESHOLD) {
//       appendAndConsole('WARNING: Thread count threshold exceeded. Recheck scheduled.\n\n');
//     } else {
//       appendAndConsole('No warnings.\n\n');
//     }
//   }

//   // // 3) IIS LOG SUMMARY
//   // appendAndConsole(sep);
//   // appendAndConsole(titleIIS + '\n');
//   // appendAndConsole(sep);

//   // const iisResult = await IISLogCheck();
//   // if (iisResult.file) {
//   //   appendAndConsole(`File: ${iisResult.file}\n`);
//   //   appendAndConsole('\n');
//   //   appendAndConsole(`Total API Calls : ${iisResult.totalRequests}\n`);
//   //   for (const [status, count] of Object.entries(iisResult.statusCounts)) {
//   //     appendAndConsole(`  Status ${status}    : ${count}\n`);
//   //   }
//   //   appendAndConsole('\n');
//   //   if (iisResult.warningHighApi) {
//   //     appendAndConsole('WARNING: High API activity detected.\n\n');
//   //   } else {
//   //     appendAndConsole('No warnings.\n\n');
//   //   }
//   // } else {
//   //   appendAndConsole(`File: N/A\n\nTotal API Calls : 0\n\nNo warnings.\n\n`);
//   // }


//   // 3) IIS LOG SUMMARY
//   appendAndConsole(sep);
//   appendAndConsole(titleIIS + '\n');
//   appendAndConsole(sep);

//   const iisResult = await IISLogCheck();
//   if (iisResult.file) {
//     appendAndConsole(`File: ${iisResult.file}\n`);
//     appendAndConsole('\n');
//     appendAndConsole(`Total API Calls : ${iisResult.totalRequests}\n`);

//     for (const [status, count] of Object.entries(iisResult.statusCounts)) {
//       appendAndConsole(`  Status ${status}    : ${count}\n`);
//     }

//     appendAndConsole('\n');

//     if (iisResult.warningHighApi) {
//       appendAndConsole('WARNING: High API activity detected.\n\n');

//       // ✅ SEND EMAIL WHEN API LOAD IS HIGH
//       sendEmailAlert(
//         'IIS Logs',
//         `High API activity detected.\nFile: ${iisResult.file}\nTotal Requests: ${iisResult.totalRequests}`,
//         'IIS Log Alert'
//       );

//     } else {
//       appendAndConsole('No warnings.\n\n');
//     }
//   } else {
//     appendAndConsole(`File: N/A\n\nTotal API Calls : 0\n\nNo warnings.\n\n`);
//   }

//   // 4) IIS / SYSTEM CHECK SUMMARY
//   appendAndConsole(sep);
//   appendAndConsole(titleSys + '\n');
//   appendAndConsole(sep);

//   // a) IIS App Pool - Maximum Worker Processes
//   try {
//     const psCommand = `C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Import-Module WebAdministration; (Get-Item 'IIS:\\AppPools\\${appPoolName}').processModel.maxProcesses | ConvertTo-Json -Compress"`;
//     const maxWorkers = await new Promise(resolve => {
//       exec(psCommand, { timeout: 10_000 }, (error, stdout, stderr) => {
//         if (error || stderr || !stdout) return resolve(null);
//         try {
//           const val = JSON.parse(stdout.trim());
//           resolve(val);
//         } catch {
//           resolve(stdout.trim());
//         }
//       });
//     });

//     appendAndConsole(`[${timestamp}] IIS App Pool (${appPoolName})\n`);
//     appendAndConsole(`   Maximum Worker Processes : ${maxWorkers !== null ? maxWorkers : 'N/A'}\n\n`);
//   } catch (e) {
//     appendAndConsole(`IIS App Pool check failed: ${e.message}\n\n`);
//   }

//   // b) MySQL Usage
//   const mysqlInfo = await checkMySQLUsage();
//   appendAndConsole(`[${timestamp}] MySQL Usage\n`);
//   appendAndConsole(`   CPU    : ${mysqlInfo.cpu !== null ? mysqlInfo.cpu + '%' : 'N/A'}\n`);
//   appendAndConsole(`   Memory : ${mysqlInfo.mem !== null ? mysqlInfo.mem + '%' : 'N/A'}\n`);
//   appendAndConsole(`   Status : ${mysqlInfo.ok ? 'MySQL usage normal' : 'MySQL usage check failed'}\n\n`);

//   // c) Email Alert Status - we cannot get SMTP response synchronously from transporter.sendMail here (it is async),
//   // but our sendEmailAlert logs results to logFile when called. Show a placeholder and rely on those logs being appended.
//   appendAndConsole('Email Alert Status\n');
//   appendAndConsole('   Email sent successfully: (see appended logs for SMTP responses)\n\n');

//   appendAndConsole(dashSep);

//   // 5) RECHECK STATUS (always print)
//   appendAndConsole(sep);
//   appendAndConsole(titleRecheck + '\n');
//   appendAndConsole(sep);
//   if (!RECHECK_ATTEMPTS_LOG.length) {
//     appendAndConsole('\nNo rechecks performed this cycle.\n\n');
//   } else {
//     for (const entry of RECHECK_ATTEMPTS_LOG) {
//       const time = new Date().toLocaleString('en-IN', { hour12: true });
//       appendAndConsole(`Recheck Attempt ${entry.attempt}  (${time})\n`);
//       appendAndConsole(`   Register Queue : ${entry.register !== null ? entry.register : 'N/A'}\n`);
//       appendAndConsole(`   Total Queue    : ${entry.total !== null ? entry.total : 'N/A'}\n`);
//       appendAndConsole(`   Threads        : ${entry.threads !== null ? entry.threads : 'N/A'}\n`);
//       appendAndConsole(`   WARNING        : ${entry.note}\n\n`);
//     }
//   }

//   appendAndConsole(dashSep);

//   // 6) SERVICE RESTART ACTION (always print)
//   appendAndConsole(sep);
//   appendAndConsole(titleRestart + '\n');
//   appendAndConsole(sep);

//   if (!SERVICE_RESTART_LOG) {
//     appendAndConsole(`Service Action : No restart action in this cycle\n\n`);
//   } else {
//     appendAndConsole(`Service Action : ${SERVICE_RESTART_LOG.action}\n\n`);
//     for (const step of SERVICE_RESTART_LOG.steps) {
//       appendAndConsole(`[${step.time}] Status : ${step.status}\n`);
//       // Optionally include step.output trimmed
//       if (step.output) {
//         const out = String(step.output).replace(/\r?\n/g, '\n').slice(0, 800); // truncate big outputs
//         //  appendAndConsole(`   Output: ${out}\n`);
//       }
//     }
//     appendAndConsole('\nEmail Alert Status\n');
//     appendAndConsole('   Email sent successfully: (see appended logs for SMTP responses)\n\n');
//   }

//   appendAndConsole(repeatChar('=', TOTAL_WIDTH) + '\n\n');
// }

// // Run once and optionally schedule
// (async () => {
//   try {
//     await logStatus();
//     // If you'd like to enable periodic scheduling, uncomment the line below:
//     // setInterval(async () => { await logStatus(); }, CHECK_INTERVAL_MS);
//   } catch (err) {
//     fs.appendFileSync(logFile, `Fatal error in logStatus: ${err.message}\n`);
//     console.error('Fatal error in logStatus:', err);
//   }
// })();


// monitor-formatted.js (rewritten)
// Clean, robust, non-blocking monitoring script
// - checkQueueFile() returns instantly
// - Recheck cycle runs in background: 3 attempts spaced by RECHECK_INTERVAL_MS
// - If still above threshold after 3 attempts, restart service and send email
// - Only schedule rechecks when the observed value increases by JUMP_LIMIT above previous max
// Requires: config.json, nodemailer, Node.js (Windows environment with PowerShell & sc)

const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');
const util = require('util');
const nodemailer = require('nodemailer');

// promisified exec wrapper with sensible defaults
function execPromise(command, opts = {}) {
  return new Promise((resolve) => {
    exec(command, { windowsHide: true, timeout: opts.timeout || 20000 }, (err, stdout, stderr) => {
      resolve({ err, stdout: stdout || '', stderr: stderr || '' });
    });
  });
}

// ------------------- CONFIG -------------------
function loadConfig() {
  try {
    const exeDir = path.dirname(process.execPath || process.argv[1]);
    const configPath = path.join(exeDir, 'config.json');
    if (!fs.existsSync(configPath)) {
      console.error('❌ config.json not found near executable.');
      process.exit(1);
    }
    return JSON.parse(fs.readFileSync(configPath, 'utf8'));
  } catch (err) {
    console.error('❌ Error reading config.json:', err.message);
    process.exit(1);
  }
}

const config = loadConfig();

const transporter = nodemailer.createTransport({
  host: config.smtp.host,
  port: config.smtp.port,
  auth: { user: config.smtp.user, pass: config.smtp.pass },
});

const logDir = config.paths.logDir || 'C:\\logs';
if (!fs.existsSync(logDir)) fs.mkdirSync(logDir, { recursive: true });

function getLogFilePath() {
  const today = new Date();
  const yyyy = today.getFullYear();
  const mm = String(today.getMonth() + 1).padStart(2, '0');
  const dd = String(today.getDate()).padStart(2, '0');
  const fileName = `WatchDog_${yyyy}-${mm}-${dd}.log`;
  return path.join(logDir, fileName);
}

let logFile = getLogFilePath();
setInterval(() => { logFile = getLogFilePath(); }, 60 * 60 * 1000);

// globals from config
const queueFilePath = config.paths.queueFilePath;
const baseDir = config.paths.iisLogDir;
const SERVICE_NAME = config.service.name;
const EMAIL_USER = config.email.to;
const THRESHOLD = config.thresholds.queue;
const CHECK_INTERVAL_MS = config.thresholds.checkIntervalMs || 60_000;
const RECHECK_INTERVAL_MS = config.thresholds.recheckIntervalMs || 5_000; // used for scheduled rechecks
const MAX_RECHECK_ATTEMPTS = config.thresholds.maxRecheckAttempts || 3;
const appPoolName = config.service.appPoolName;
const JUMP_LIMIT = config.thresholds.jumpLimit || 100; // require increase by this much to schedule rechecks
  RECHECK_ATTEMPTS_LOG = [];
  SERVICE_RESTART_LOG = null;
// Formatting helpers (kept similar to original)
const COL_WIDTHS = { serviceName: 26, status: 12, cpu: 10, threads: 10, memory: 12 };
const GAP = 3;
const NUM_COLS = 5;
const TOTAL_WIDTH = COL_WIDTHS.serviceName + COL_WIDTHS.status + COL_WIDTHS.cpu + COL_WIDTHS.threads + COL_WIDTHS.memory + GAP * (NUM_COLS - 1);
function repeatChar(ch, n) { return ch.repeat(Math.max(0, n)); }
function centerText(text, width) { text = String(text || ''); if (text.length >= width) return text.slice(0, width); const space = width - text.length; const left = Math.floor(space / 2); const right = space - left; return repeatChar(' ', left) + text + repeatChar(' ', right); }
function padRight(text, width) { text = String(text || ''); if (text.length >= width) return text.slice(0, width); return text + repeatChar(' ', width - text.length); }
function padLeft(text, width) { text = String(text || ''); if (text.length >= width) return text.slice(0, width); return repeatChar(' ', width - text.length) + text; }
function formatServiceRow({ name, status, cpu, threads, memory }) {
  const parts = [];
  parts.push(padRight(name || '', COL_WIDTHS.serviceName));
  parts.push(repeatChar(' ', GAP));
  parts.push(padRight(status || '', COL_WIDTHS.status));
  parts.push(repeatChar(' ', GAP));
  parts.push(padLeft(cpu !== undefined && cpu !== null ? cpu : '', COL_WIDTHS.cpu));
  parts.push(repeatChar(' ', GAP));
  parts.push(padLeft(threads !== undefined && threads !== null ? threads : '', COL_WIDTHS.threads));
  parts.push(repeatChar(' ', GAP));
  parts.push(padLeft(memory || '', COL_WIDTHS.memory));
  return parts.join('');
}

function appendAndConsole(text) {
  try { fs.appendFileSync(logFile, text); } catch (e) { console.error('Failed to append to log file:', e.message); }
  console.log(text.trimEnd());
}

// ------------------- Queue parsing helpers -------------------
function parseQueueContent(content) {
  const regex = /Total Register Queue Size\s*=\s*(\d+).*?Total Queue Size\s*=\s*(\d+).*?Total current process thread count\s*=\s*(\d+)/gis;
  let match, lastMatch = null;
  while ((match = regex.exec(content)) !== null) lastMatch = match;
  if (!lastMatch) return null;
  return {
    regQueue: parseInt(lastMatch[1], 10),
    totalQueue: parseInt(lastMatch[2], 10),
    threadCount: parseInt(lastMatch[3], 10),
  };
}

function readCurrentQueueValuesSafe(filePath) {
  if (!fs.existsSync(filePath)) return null;
  try {
    const content = fs.readFileSync(filePath, 'utf-8');
    return parseQueueContent(content);
  } catch (e) {
    return null;
  }
}

// ------------------- Recheck scheduler (background) -------------------
let recheckRunning = false;
let LAST_MAX_VALUE = 0; // track previous max to require jump

function scheduleRechecks(initialValues) {
  const maxValue = Math.max(initialValues.regQueue || 0, initialValues.totalQueue || 0, initialValues.threadCount || 0);

  // Only schedule if first time above threshold or increase >= JUMP_LIMIT
  if (maxValue <= THRESHOLD) return;
  if (recheckRunning) {
    appendAndConsole(`Recheck already running — skipping schedule (maxValue=${maxValue}).\n`);
    return;
  }

  if (LAST_MAX_VALUE === 0 || (maxValue - LAST_MAX_VALUE) >= JUMP_LIMIT) {
    LAST_MAX_VALUE = maxValue;
   // appendAndConsole(`⚠️ Threshold exceeded (value=${maxValue}). Scheduling rechecks...\n`);
    recheckRunning = true;
    performRecheckCycle(initialValues)
      .catch(err => appendAndConsole(`Recheck cycle error: ${err.message || err}\n`)
    )
      .finally(() => { recheckRunning = false; });
  } else {
//    appendAndConsole(`Threshold exceeded but jump < ${JUMP_LIMIT} (maxValue=${maxValue}, last=${LAST_MAX_VALUE}) — not scheduling rechecks.\n`);
  }
}

async function performRecheckCycle(initialValues) {


  for (let attempt = 1; attempt <= MAX_RECHECK_ATTEMPTS; attempt++) {
    // Read fresh values
   // const vals = readCurrentQueueValuesSafe();
     const latestQueueFile = getLatestQueueTraceFile(config.paths.queueFolderPath);

  if (!latestQueueFile) {
    return { found: false, note: `No QueueTraceFile found in folder: ${config.paths.queueFolderPath}` };
  }

  // Replace old queueFilePath usage
  const vals = readCurrentQueueValuesSafe(latestQueueFile);
    const now = new Date().toLocaleString('en-IN', { hour12: true });

    if (!vals) {
      RECHECK_ATTEMPTS_LOG.push({ attempt, register: null, total: null, threads: null, note: 'QueueTraceFile missing' });
    } else {
      const { regQueue, totalQueue, threadCount } = vals;
      const statusNote = (regQueue > THRESHOLD || totalQueue > THRESHOLD || threadCount > THRESHOLD) ? 'Values still high' : 'Normalized';
      RECHECK_ATTEMPTS_LOG.push({ attempt, register: regQueue, total: totalQueue, threads: threadCount, note: statusNote });
      appendAndConsole(`${new Date().toLocaleString()} - Recheck Attempt ${attempt}  (${now})\n   Register Queue : ${regQueue}\n   Total Queue    : ${totalQueue}\n   Threads        : ${threadCount}\n   NOTE           : ${statusNote}\n\n`);

      if (statusNote === 'Normalized') {
        appendAndConsole('Values normalized during rechecks. No further action required.\n\n');
        LAST_MAX_VALUE = 0; // reset
        return;
      }

      // if this is last attempt and still high -> restart + email
      if (attempt === MAX_RECHECK_ATTEMPTS) {
        appendAndConsole('Max rechecks reached and values still high. Attempting service restart and sending alert.\n');
        const restartDetails = await restartService(SERVICE_NAME);
        SERVICE_RESTART_LOG = restartDetails;

        // build email reason
        const reason = `QueueTraceFile values still high after ${MAX_RECHECK_ATTEMPTS} attempts. Latest values: Register=${regQueue}, Total=${totalQueue}, Threads=${threadCount}`;
        await sendEmailAlert(SERVICE_NAME, reason, 'Queue Threshold Alert');
        return;
      }
    }

    // wait between attempts
    await new Promise(res => setTimeout(res, RECHECK_INTERVAL_MS));
  }
}

function getLatestQueueTraceFile(folderPath) {
    try {
        if (!fs.existsSync(folderPath)) {
            console.log("Queue folder does not exist:", folderPath);
            return null;
        }

        const files = fs
            .readdirSync(folderPath)
            .filter(name => name.startsWith("QueueTraceFile"))
            .map(name => path.join(folderPath, name));

        if (files.length === 0) {
            console.log("No QueueTraceFile found in:", folderPath);
            return null;
        }

        let latestFile = files[0];
        let latestTime = fs.statSync(latestFile).mtime;

        for (const file of files) {
            const mtime = fs.statSync(file).mtime;
            if (mtime > latestTime) {
                latestFile = file;
                latestTime = mtime;
            }
        }

        return latestFile;
    } catch (err) {
        console.error("Error finding QueueTraceFile:", err);
        return null;
    }
}


// ------------------- Check queue file (non-blocking) -------------------
// async function checkQueueFile() {
//   if (!fs.existsSync(queueFilePath)) {
//     return { found: false, note: `QueueTraceFile not found at ${queueFilePath}` };
//   }

//   const vals = readCurrentQueueValuesSafe();
//   if (!vals) {
//     return { found: true, regQueue: null, totalQueue: null, threadCount: null, note: 'No valid queue data found' };
//   }

//   const { regQueue, totalQueue, threadCount } = vals;
//   const maxValue = Math.max(regQueue, totalQueue, threadCount);

//   if (maxValue > THRESHOLD) {
//     // schedule rechecks in background but return immediately
//     scheduleRechecks({ regQueue, totalQueue, threadCount });
//   } else {
//     // keep logs from previous cycles (do not wipe them unnecessarily)
//   }

//   return { found: true, regQueue, totalQueue, threadCount, note: null };
// }

async function checkQueueFile() {
  // NEW — get latest QueueTraceFile from folder
  const latestQueueFile = getLatestQueueTraceFile(config.paths.queueFolderPath);

  if (!latestQueueFile) {
    return { found: false, note: `No QueueTraceFile found in folder: ${config.paths.queueFolderPath}` };
  }

  // Replace old queueFilePath usage
  const vals = readCurrentQueueValuesSafe(latestQueueFile);
  if (!vals) {
    return { found: true, regQueue: null, totalQueue: null, threadCount: null, note: 'No valid queue data found' };
  }

  const { regQueue, totalQueue, threadCount } = vals;
  const maxValue = Math.max(regQueue, totalQueue, threadCount);

  if (maxValue > THRESHOLD) {
    // schedule rechecks in background but return immediately
    scheduleRechecks({ regQueue, totalQueue, threadCount });
  }

  return { found: true, regQueue, totalQueue, threadCount, note: null };
}


// ------------------- Service restart -------------------
async function restartService(serviceName) {
  const result = { action: `Restarting Windows Service "${serviceName}"`, steps: [] };

  // stop
  const stop = await execPromise(`sc stop ${serviceName}`, { timeout: 20000 });
  const t1 = new Date().toLocaleString('en-IN', { hour12: true });
  if (stop.err || stop.stderr) {
    result.steps.push({ time: t1, status: 'FAILED_STOP', output: stop.err?.message || stop.stderr });
    appendAndConsole(`[${t1}] Failed to stop service ${serviceName} : ${stop.err?.message || stop.stderr}\n`);
    return result;
  }
  result.steps.push({ time: t1, status: 'STOPPED', output: stop.stdout });

  // start after short wait
  await new Promise(res => setTimeout(res, 5000));
  const start = await execPromise(`sc start ${serviceName}`, { timeout: 20000 });
  const t2 = new Date().toLocaleString('en-IN', { hour12: true });
  if (start.err || start.stderr) {
    result.steps.push({ time: t2, status: 'FAILED_START', output: start.err?.message || start.stderr });
    appendAndConsole(`[${t2}] Failed to start service ${serviceName} : ${start.err?.message || start.stderr}\n`);
    return result;
  }
  result.steps.push({ time: t2, status: 'STARTED', output: start.stdout });
  appendAndConsole(`[${t2}] Service ${serviceName} restarted successfully.\n`);

  return result;
}

// ------------------- MySQL check (kept similar) -------------------
async function checkMySQLUsage(attempt = 1) {
  try {
    const psCommand = `powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -Name mysqld -ErrorAction SilentlyContinue | Select-Object CPU, PM, @{Name='CPUPercent';Expression={[math]::Round(($_.CPU / (Get-Date - $_.StartTime).TotalSeconds)*100,2)}}, @{Name='MemPercent';Expression={[math]::Round(($_.WorkingSet64 / (Get-CimInstance Win32_ComputerSystem).TotalPhysicalMemory)*100,2)}} | ConvertTo-Json -Compress"`;
    const res = await execPromise(psCommand, { timeout: 10000 });
    if (res.err || res.stderr || !res.stdout.trim()) return { cpu: null, mem: null, ok: false, note: 'Failed to get MySQL process stats' };
    const data = JSON.parse(res.stdout.trim());
    const proc = Array.isArray(data) ? data[0] : data;
    const cpuPercent = proc?.CPUPercent ?? 0;
    const memPercent = proc?.MemPercent ?? 0;

    if ((cpuPercent >= 95 || memPercent >= 95) && attempt < 3) {
      await new Promise(res0 => setTimeout(res0, 10000));
      return checkMySQLUsage(attempt + 1);
    }

    if (cpuPercent >= 95 || memPercent >= 95) {
      await sendEmailAlert('MySQL', `High CPU/Memory usage detected — CPU ${cpuPercent}%, Memory ${memPercent}%`, 'MYSQL Space Alert');
    }

    return { cpu: cpuPercent, mem: memPercent, ok: true, note: null };
  } catch (e) {
    return { cpu: null, mem: null, ok: false, note: e.message };
  }
}

// ------------------- IIS Log Check -------------------
async function IISLogCheck() {
  try {
    if (!fs.existsSync(baseDir)) return { file: null, totalRequests: 0, statusCounts: {}, warningHighApi: false, note: `IIS base dir not found: ${baseDir}` };

    const folders = fs.readdirSync(baseDir).map(name => { const fullPath = path.join(baseDir, name); try { const stat = fs.statSync(fullPath); return stat.isDirectory() ? { name, time: stat.mtime } : null; } catch { return null; } }).filter(Boolean).sort((a, b) => b.time - a.time);
    if (!folders.length) return { file: null, totalRequests: 0, statusCounts: {}, warningHighApi: false, note: `No IIS subfolders found in ${baseDir}` };

    const latestFolder = path.join(baseDir, folders[0].name);
    const files = fs.readdirSync(latestFolder).filter(f => f.endsWith('.log') || f.endsWith('.txt')).map(name => { const fullPath = path.join(latestFolder, name); const stat = fs.statSync(fullPath); return { name, time: stat.mtime, fullPath }; }).sort((a, b) => b.time - a.time);
    if (!files.length) return { file: null, totalRequests: 0, statusCounts: {}, warningHighApi: false, note: `No log files found in ${latestFolder}` };

    const latest = files[0];
    const content = fs.readFileSync(latest.fullPath, 'utf-8');
    const lines = content.split('\n').filter(line => line && !line.startsWith('#'));
    let totalRequests = 0; const statusCounts = {};
    for (const line of lines) {
      const parts = line.trim().split(/\s+/);
      const status = parts[parts.length - 4];
      if (!isNaN(Number(status))) { totalRequests++; statusCounts[status] = (statusCounts[status] || 0) + 1; }
    }
    const warningHighApi = totalRequests > 100;
    return { file: latest.name, totalRequests, statusCounts, warningHighApi, note: null };
  } catch (err) {
    return { file: null, totalRequests: 0, statusCounts: {}, warningHighApi: false, note: `IISLogCheck error: ${err.message}` };
  }
}

// ------------------- Email -------------------
async function sendEmailAlert(serviceName, reason = '', subjects = '') {
  const now = new Date().toLocaleString('en-IN', { hour12: true });
  const subject = `${subjects || 'Alert'}`;
  const body = `
    <h3>${subjects || 'Alert'}</h3>
    <p><b>Service:</b> ${serviceName}</p>
    <p><b>Time:</b> ${now}</p>
    <p><b>Reason:</b> ${reason || 'Threshold exceeded.'}</p>
  `;

  const mailOptions = { from: `"System Monitor" <${EMAIL_USER}>`, to: EMAIL_USER, subject, html: body };

  return new Promise((resolve) => {
    transporter.sendMail(mailOptions, (error, info) => {
      const logMsg = error ? `❌ Failed to send email alert: ${error.message}\n` : `📧 Email alert sent successfully: ${info.response}\n`;
      fs.appendFileSync(logFile, logMsg);
      appendAndConsole(logMsg);
      resolve({ ok: !error, info, error });
    });
  });
}

// ------------------- Main status logger (keeps original formatting intent) -------------------
async function logStatus() {
  const now = new Date();
  const timestamp = now.toLocaleString('en-IN', { hour12: true });
  const sep = repeatChar('=', TOTAL_WIDTH) + '\n';
  const dashSep = repeatChar('-', TOTAL_WIDTH) + '\n';

  const titleTime = centerText(timestamp, TOTAL_WIDTH)
  const titleService = centerText('SERVICE STATUS SUMMARY', TOTAL_WIDTH);
  const titleQueue = centerText('QUEUE MONITOR', TOTAL_WIDTH);
  const titleIIS = centerText('IIS LOG SUMMARY', TOTAL_WIDTH);
  const titleSys = centerText('IIS / SYSTEM CHECK SUMMARY', TOTAL_WIDTH);
  const titleRecheck = centerText('RECHECK STATUS (THREAD / QUEUE MONITOR)', TOTAL_WIDTH);
  const titleRestart = centerText('SERVICE RESTART ACTION', TOTAL_WIDTH);

  appendAndConsole(sep);
  appendAndConsole(centerText('', TOTAL_WIDTH) + '\n');
  appendAndConsole(titleTime + '\n');
  appendAndConsole(titleService + '\n');
  appendAndConsole(sep);

  // Header row
  const headerRow = [padRight('Service Name', COL_WIDTHS.serviceName), repeatChar(' ', GAP), padRight('Status', COL_WIDTHS.status), repeatChar(' ', GAP), padLeft('CPU', COL_WIDTHS.cpu), repeatChar(' ', GAP), padLeft('Threads', COL_WIDTHS.threads), repeatChar(' ', GAP), padLeft('Memory', COL_WIDTHS.memory)].join('');
  appendAndConsole(headerRow + '\n');
  appendAndConsole((repeatChar('-', COL_WIDTHS.serviceName) + repeatChar(' ', GAP) + repeatChar('-', COL_WIDTHS.status) + repeatChar(' ', GAP) + repeatChar('-', COL_WIDTHS.cpu) + repeatChar(' ', GAP) + repeatChar('-', COL_WIDTHS.threads) + repeatChar(' ', GAP) + repeatChar('-', COL_WIDTHS.memory)) + '\n');

  const processes = [
    { name: 'BarCommandAPI.exe', procName: 'BarCommandAPI' },
    { name: 'PMSAdapterAPI.exe', procName: 'PMSAdapterAPI' },
    { name: 'mysqld.exe', procName: 'mysqld' },
    { name: 'Mos10_AlarmService.exe', procName: 'Mos10_AlarmService' },
    { name: 'Mos10_RefillAdapter.exe', procName: 'Mos10_RefillAdapter' },
    { name: 'MMSReportGenerator.exe', procName: 'MMSReportGenerator' },
  ];

  const procPromises = processes.map(async p => {
    try {
      const ps = `powershell -NoProfile -ExecutionPolicy Bypass -Command "Get-Process -Name ${p.procName} -ErrorAction SilentlyContinue | Select-Object @{Name='CPU';Expression={[math]::Round($_.CPU,4)}}, @{Name='Threads';Expression={$_.Threads.Count}}, @{Name='MemMB';Expression={[math]::Round($_.WorkingSet64/1MB,0)}} | ConvertTo-Json -Compress"`;
      const res = await execPromise(ps, { timeout: 10000 });
      if (res.err || res.stderr || !res.stdout.trim()) return { name: p.name, status: 'NOT RUNNING', cpu: '', threads: '', memory: '' };
      const data = JSON.parse(res.stdout.trim());
      const proc = Array.isArray(data) ? data[0] : data;
      return { name: p.name, status: 'RUNNING', cpu: String(proc.CPU || ''), threads: String(proc.Threads || ''), memory: proc.MemMB ? `${proc.MemMB} MB` : '' };
    } catch (e) { return { name: p.name, status: 'ERROR', cpu: '', threads: '', memory: '' }; }
  });

  const procInfos = await Promise.all(procPromises);
  for (const info of procInfos) appendAndConsole(formatServiceRow(info) + '\n');
  appendAndConsole('\n');

  // Queue monitor
  appendAndConsole(sep);
  appendAndConsole(titleQueue + '\n');
  appendAndConsole(sep);
  const queueResult = await checkQueueFile();
  if (!queueResult.found) {
    appendAndConsole(`Total Register Queue Size : N/A\n`);
    appendAndConsole(`Total Queue Size          : N/A\n`);
    appendAndConsole(`Current Process Threads   : N/A\n`);
    appendAndConsole(`\nWARNING: QueueTraceFile not found at ${queueFilePath}\n\n`);
  } else {
    appendAndConsole(`Total Register Queue Size : ${queueResult.regQueue !== null ? queueResult.regQueue : 'N/A'}\n`);
    appendAndConsole(`Total Queue Size          : ${queueResult.totalQueue !== null ? queueResult.totalQueue : 'N/A'}\n`);
    appendAndConsole(`Current Process Threads   : ${queueResult.threadCount !== null ? queueResult.threadCount : 'N/A'}\n\n`);
    if (queueResult.regQueue > THRESHOLD || queueResult.totalQueue > THRESHOLD || queueResult.threadCount > THRESHOLD) {
      appendAndConsole('WARNING: Thread count threshold exceeded. Recheck scheduled.\n\n');
    } else {
      appendAndConsole('No warnings.\n\n');
    }
  }

  // IIS log summary
  appendAndConsole(sep);
  appendAndConsole(titleIIS + '\n');
  appendAndConsole(sep);
  const iisResult = await IISLogCheck();
  if (iisResult.file) {
    appendAndConsole(`File: ${iisResult.file}\n\n`);
    appendAndConsole(`Total API Calls : ${iisResult.totalRequests}\n`);
    for (const [status, count] of Object.entries(iisResult.statusCounts)) appendAndConsole(`  Status ${status}    : ${count}\n`);
    appendAndConsole('\n');
    if (iisResult.warningHighApi) {
      appendAndConsole('WARNING: High API activity detected.\n\n');
      await sendEmailAlert('IIS Logs', `High API activity detected.\nFile: ${iisResult.file}\nTotal Requests: ${iisResult.totalRequests}`, 'IIS Log Alert');
    } else {
      appendAndConsole('No warnings.\n\n');
    }
  } else {
    appendAndConsole(`File: N/A\n\nTotal API Calls : 0\n\nNo warnings.\n\n`);
  }

  // IIS/System checks
  appendAndConsole(sep);
  appendAndConsole(titleSys + '\n');
  appendAndConsole(sep);
  try {
    const psCommand = `C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe -NoProfile -ExecutionPolicy Bypass -Command "Import-Module WebAdministration; (Get-Item 'IIS:\\AppPools\\${appPoolName}').processModel.maxProcesses | ConvertTo-Json -Compress"`;
    const res = await execPromise(psCommand, { timeout: 10000 });
    let maxWorkers = null;
    if (!res.err && res.stdout) {
      try { maxWorkers = JSON.parse(res.stdout.trim()); } catch { maxWorkers = res.stdout.trim(); }
    }
    appendAndConsole(`[${timestamp}] IIS App Pool (${appPoolName})\n`);
    appendAndConsole(`   Maximum Worker Processes : ${maxWorkers !== null ? maxWorkers : 'N/A'}\n\n`);
  } catch (e) {
    appendAndConsole(`IIS App Pool check failed: ${e.message}\n\n`);
  }

  // MySQL usage
  const mysqlInfo = await checkMySQLUsage();
  appendAndConsole(`[${timestamp}] MySQL Usage\n`);
  appendAndConsole(`   CPU    : ${mysqlInfo.cpu !== null ? mysqlInfo.cpu + '%' : 'N/A'}\n`);
  appendAndConsole(`   Memory : ${mysqlInfo.mem !== null ? mysqlInfo.mem + '%' : 'N/A'}\n`);
  appendAndConsole(`   Status : ${mysqlInfo.ok ? 'MySQL usage normal' : 'MySQL usage check failed'}\n\n`);

 //appendAndConsole('Email Alert Status\n');
  //appendAndConsole('   Email sent successfully: (see appended logs for SMTP responses)\n\n');
  appendAndConsole(dashSep);

  // Recheck status
  appendAndConsole(sep);
  appendAndConsole(titleRecheck + '\n');
  appendAndConsole(sep);
  if (!RECHECK_ATTEMPTS_LOG || !RECHECK_ATTEMPTS_LOG.length) {
    appendAndConsole('\nNo rechecks performed this cycle.\n\n');
  } else {
    for (const entry of RECHECK_ATTEMPTS_LOG) {
      const time = new Date().toLocaleString('en-IN', { hour12: true });
      appendAndConsole(`${new Date().toLocaleString()} - Recheck Attempt ${entry.attempt}  (${time})\n`);
      appendAndConsole(`   Register Queue : ${entry.register !== null ? entry.register : 'N/A'}\n`);
      appendAndConsole(`   Total Queue    : ${entry.total !== null ? entry.total : 'N/A'}\n`);
      appendAndConsole(`   Threads        : ${entry.threads !== null ? entry.threads : 'N/A'}\n`);
      appendAndConsole(`   WARNING        : ${entry.note}\n\n`);
    }
  }
  appendAndConsole(dashSep);

  // Restart action

  if (!SERVICE_RESTART_LOG) {

    // appendAndConsole(`Service Action : No restart action in this cycle\n\n`);
  } else {
    appendAndConsole(sep);
    appendAndConsole(titleRestart + '\n');
    appendAndConsole(sep);
    appendAndConsole(`Service Action : ${SERVICE_RESTART_LOG.action}\n\n`);
    for (const step of SERVICE_RESTART_LOG.steps) {
      appendAndConsole(`[${step.time}] Status : ${step.status}\n`);
    }
    appendAndConsole('\nEmail Alert Status\n');
    appendAndConsole('   Email sent successfully: (see appended logs for SMTP responses)\n\n');
  }

  appendAndConsole(repeatChar('=', TOTAL_WIDTH) + '\n\n');
}

// Run once and optionally schedule
(async () => {
  try {
    await logStatus();
    // Periodic scheduling (uncomment to enable periodic logs)
    // setInterval(async () => { await logStatus(); }, CHECK_INTERVAL_MS);
  } catch (err) {
    fs.appendFileSync(logFile, `Fatal error in logStatus: ${err.message}\n`);
    console.error('Fatal error in logStatus:', err);
  }
})();
