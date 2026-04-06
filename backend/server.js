const express = require("express")
const cors = require("cors")
const bodyParser = require("body-parser")
const { exec, spawn, execFile } = require("child_process")
const fs = require("fs").promises
const fsSync = require("fs")
const path = require("path")
const WebSocket = require("ws")
const crypto = require("crypto")
const os = require("os")

const app = express()

app.use(cors())
app.use(bodyParser.json({ limit: '10mb' }))

app.use(express.static(path.join(__dirname, '../frontend')))

const tempDir = path.join(__dirname, "../temp")
const cacheDir = path.join(__dirname, "../cache")

// Ensure directories exist
if (!fsSync.existsSync(tempDir)) {
 fsSync.mkdirSync(tempDir, { recursive: true })
}
if (!fsSync.existsSync(cacheDir)) {
 fsSync.mkdirSync(cacheDir, { recursive: true })
}

// Performance optimizations
const MAX_CONCURRENT_EXECUTIONS = Math.max(2, os.cpus().length - 1)
let activeExecutions = 0
const executionQueue = []

// Compilation cache
const compilationCache = new Map()
const CACHE_MAX_SIZE = 100

// Preload compilers (keep warm)
let compilerProcesses = new Map()

// Generate unique ID for files
function generateUniqueId() {
 return crypto.randomBytes(4).toString('hex') // Shorter for performance
}

// Fast hash for caching
function hashCode(str) {
 let hash = 0
 for (let i = 0; i < str.length; i++) {
  const char = str.charCodeAt(i)
  hash = ((hash << 5) - hash) + char
  hash = hash & hash // Convert to 32-bit integer
 }
 return Math.abs(hash).toString(36)
}

// Compilation caching
async function getCachedCompilation(language, code) {
 const codeHash = hashCode(code)
 const cacheKey = `${language}_${codeHash}`
 const cachePath = path.join(cacheDir, cacheKey)

 // Check if cached executable exists
 try {
  await fs.access(cachePath)
  return cachePath
 } catch {
  return null
 }
}

async function cacheCompilation(language, code, executablePath) {
 const codeHash = hashCode(code)
 const cacheKey = `${language}_${codeHash}`
 const cachePath = path.join(cacheDir, cacheKey)

 // Clean old cache if needed
 if (compilationCache.size >= CACHE_MAX_SIZE) {
  const oldestKey = compilationCache.keys().next().value
  const oldestPath = compilationCache.get(oldestKey)
  try {
   await fs.unlink(oldestPath)
  } catch (e) {
   console.warn('Failed to clean cache:', e.message)
  }
  compilationCache.delete(oldestKey)
 }

 // Copy executable to cache
 try {
  await fs.copyFile(executablePath, cachePath)
  compilationCache.set(cacheKey, cachePath)
  return cachePath
 } catch (e) {
  console.warn('Failed to cache compilation:', e.message)
  return executablePath
 }
}

// Execution queue management
function queueExecution(task) {
 return new Promise((resolve, reject) => {
  executionQueue.push({ task, resolve, reject })
  processQueue()
 })
}

async function processQueue() {
 if (activeExecutions >= MAX_CONCURRENT_EXECUTIONS || executionQueue.length === 0) {
  return
 }

 activeExecutions++
 const { task, resolve, reject } = executionQueue.shift()

 try {
  const result = await task()
  resolve(result)
 } catch (error) {
  reject(error)
 } finally {
  activeExecutions--
  // Process next in queue
  setImmediate(processQueue)
 }
}

// Optimized binary execution with streaming
function executeBinary(exePath, inputPath, res, uniqueId, language) {
 const startTime = Date.now()

 // Use spawn for streaming output
 const args = []
 let inputStream = null

 if (inputPath) {
  inputStream = fsSync.createReadStream(inputPath)
 }

 const child = spawn(exePath, args, {
  stdio: inputStream ? ['pipe', 'pipe', 'pipe'] : ['inherit', 'pipe', 'pipe'],
  timeout: 5000
 })

 let stdout = ''
 let stderr = ''

 if (inputStream) {
  inputStream.pipe(child.stdin)
 }

 child.stdout.on('data', (data) => {
  stdout += data.toString()
 })

 child.stderr.on('data', (data) => {
  stderr += data.toString()
 })

 child.on('close', (code, signal) => {
  const endTime = Date.now()
  console.log(`✅ ${language} execution completed in ${endTime - startTime}ms`)

  // Clean up files
  cleanupFiles(inputPath, exePath)

  if (code !== 0 && code !== null) {
   if (signal === 'SIGTERM' || code === 'ETIMEDOUT') {
    return res.json({ output: `Execution Error: Program timed out\n${stdout}\n${stderr}` })
   }
   return res.json({ output: `Runtime Error (exit code ${code}):\n${stdout}\n${stderr}` })
  }

  const output = stdout || stderr || "Program executed successfully (no output)"
  res.json({ output: output })
 })

 child.on('error', (err) => {
  console.error(`❌ ${language} execution error:`, err)
  cleanupFiles(inputPath, exePath)
  res.json({ output: `Execution Error: ${err.message}` })
 })
}

app.get("/", (req, res) => {
 res.send("CodeCraft Online Compiler Backend Running 🚀")
})

app.post("/run", (req, res) => {
 const { code, language, input } = req.body

 console.log("🚀 Code received:", language, "Length:", code ? code.length : 0)

 if (!code || !language) {
  return res.status(400).json({ output: "Error: Code and language are required" })
 }

 const uniqueId = generateUniqueId()
 let filePath
 let inputPath

 // Set file paths based on language with unique names
 switch (language) {
  case "cpp":
   filePath = path.join(tempDir, `code_${uniqueId}.cpp`)
   break
  case "python":
   filePath = path.join(tempDir, `code_${uniqueId}.py`)
   break
  case "javascript":
   filePath = path.join(tempDir, `code_${uniqueId}.js`)
   break
  case "java":
   filePath = path.join(tempDir, `Main_${uniqueId}.java`)
   break
  default:
   return res.status(400).json({ output: `Error: Unsupported language '${language}'` })
 }

 try {
  fsSync.writeFileSync(filePath, code)
  console.log("📝 Code written to file:", filePath)

  if (input) {
   inputPath = path.join(tempDir, `input_${uniqueId}.txt`)
   fsSync.writeFileSync(inputPath, input)
   console.log("📝 Input written to file:", inputPath)
  }
 } catch (writeErr) {
  console.error("❌ File write error:", writeErr)
  return res.status(500).json({ output: "Error: Failed to write code file" })
 }

 // Execute based on language
 switch (language) {
  case "cpp":
   executeCpp(filePath, inputPath, res, uniqueId)
   break
  case "python":
   executePython(filePath, inputPath, res, uniqueId)
   break
  case "javascript":
   executeJavaScript(filePath, inputPath, res, uniqueId)
   break
  case "java":
   executeJava(filePath, inputPath, res, uniqueId)
   break
 }
})

async function executeCpp(filePath, inputPath, res, uniqueId) {
 console.log("🔨 Compiling C++ code...")

 const exePath = path.join(tempDir, `program_${uniqueId}.exe`)

 // Check cache first
 const cachedExe = await getCachedCompilation('cpp', await fs.readFile(filePath, 'utf8'))
 if (cachedExe) {
  console.log("✅ Using cached C++ executable")
  return executeBinary(cachedExe, inputPath, res, uniqueId, 'cpp')
 }

 // Compile with execFile for better performance
 const compileProcess = execFile('g++', ['-O2', filePath, '-o', exePath], {
  timeout: 5000,
  maxBuffer: 1024 * 1024
 }, async (compileErr, compileStdout, compileStderr) => {
  // Clean up source file immediately
  try { await fs.unlink(filePath) } catch (e) {}

  if (compileErr) {
   console.error("❌ C++ compilation failed:", compileStderr)
   cleanupFiles(inputPath, exePath)
   return res.json({ output: `Compilation Error:\n${compileStderr || compileErr.message}` })
  }

  console.log("✅ C++ compilation successful, caching...")

  // Cache the compilation
  const cachedPath = await cacheCompilation('cpp', await fs.readFile(filePath, 'utf8'), exePath)

  // Execute the program
  executeBinary(cachedPath, inputPath, res, uniqueId, 'cpp')
 })
}

async function executePython(filePath, inputPath, res, uniqueId) {
 console.log("🐍 Running Python code...")

 const startTime = Date.now()
 const args = [filePath]

 if (inputPath) {
  // For Python, we need to handle input differently
  const inputStream = fsSync.createReadStream(inputPath)
  const child = spawn('python', args, {
   stdio: ['pipe', 'pipe', 'pipe'],
   timeout: 5000
  })

  let stdout = ''
  let stderr = ''

  inputStream.pipe(child.stdin)

  child.stdout.on('data', (data) => {
   stdout += data.toString()
  })

  child.stderr.on('data', (data) => {
   stderr += data.toString()
  })

  child.on('close', (code, signal) => {
   const endTime = Date.now()
   console.log(`✅ Python execution completed in ${endTime - startTime}ms`)
   cleanupFiles(filePath, inputPath)

   if (code !== 0 && code !== null) {
    if (signal === 'SIGTERM') {
     return res.json({ output: `Execution Error: Program timed out\n${stdout}\n${stderr}` })
    }
    return res.json({ output: `Runtime Error (exit code ${code}):\n${stdout}\n${stderr}` })
   }

   const output = stdout || stderr || "Program executed successfully (no output)"
   res.json({ output: output })
  })

  child.on('error', (err) => {
   console.error("❌ Python execution error:", err)
   cleanupFiles(filePath, inputPath)
   res.json({ output: `Execution Error: ${err.message}` })
  })
 } else {
  // No input, use execFile for better performance
  execFile('python', args, { timeout: 5000, maxBuffer: 1024 * 1024 }, (error, stdout, stderr) => {
   const endTime = Date.now()
   console.log(`✅ Python execution completed in ${endTime - startTime}ms`)
   cleanupFiles(filePath, inputPath)

   if (error) {
    if (error.killed || error.code === 'ETIMEDOUT') {
     return res.json({ output: `Execution Error: Program timed out\n${stdout || ''}\n${stderr || ''}` })
    }
    return res.json({ output: `Error:\n${stderr || error.message}\n${stdout || ''}` })
   }

   res.json({ output: stdout || "Program executed successfully (no output)" })
  })
 }
}

async function executeJavaScript(filePath, inputPath, res, uniqueId) {
 console.log("🟨 Running JavaScript code...")

 const startTime = Date.now()

 try {
  // Read files asynchronously for better performance
  const [code, inputData] = await Promise.all([
   fs.readFile(filePath, 'utf8'),
   inputPath ? fs.readFile(inputPath, 'utf8') : Promise.resolve('')
  ])

  let output = ''

  // Create a mock console and input system
  const mockConsole = {
   log: (...args) => {
    output += args.map(arg =>
     typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
    ).join(' ') + '\n'
   },
   error: (...args) => {
    output += 'Error: ' + args.map(arg =>
     typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
    ).join(' ') + '\n'
   },
   warn: (...args) => {
    output += 'Warning: ' + args.map(arg =>
     typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)
    ).join(' ') + '\n'
   }
  }

  // Mock readline for basic input support
  const mockReadline = {
   question: (query, callback) => {
    // For simple cases, use provided input
    const lines = inputData.split('\n').filter(line => line.trim())
    if (lines.length > 0) {
     callback(lines.shift())
    } else {
     callback('')
    }
   },
   close: () => {}
  }

  // Execute the code with vm module for better performance and security
  const vm = require('vm')
  const wrappedCode = `
   (function(console, readline) {
    global.console = console;
    global.readline = readline;
    try {
     ${code}
    } catch (err) {
     console.error('Runtime Error:', err.message);
    }
   })(mockConsole, mockReadline);
  `

  const context = vm.createContext({ global, console: mockConsole, readline: mockReadline })
  vm.runInContext(wrappedCode, context, { timeout: 5000 })

  const endTime = Date.now()
  console.log(`✅ JavaScript execution completed in ${endTime - startTime}ms`)

  cleanupFiles(filePath, inputPath)
  res.json({ output: output || "Program executed successfully (no output)" })

 } catch (error) {
  const endTime = Date.now()
  console.log(`❌ JavaScript execution failed in ${endTime - startTime}ms`)
  cleanupFiles(filePath, inputPath)
  res.json({ output: `Error:\n${error.message}` })
 }
}

async function executeJava(filePath, inputPath, res, uniqueId) {
 console.log("☕ Compiling Java code...")

 const startTime = Date.now()
 const className = `Main_${uniqueId}`
 const javaFilePath = path.join(tempDir, `${className}.java`)
 const classFilePath = path.join(tempDir, `${className}.class`)

 try {
  // Read and modify the Java code
  let javaCode = await fs.readFile(filePath, 'utf8')
  javaCode = javaCode.replace(/public class Main/, `public class ${className}`)
  await fs.writeFile(javaFilePath, javaCode)

  // Check for cached compilation
  const codeHash = hashCode(javaCode)
  const cachedClassPath = await getCachedCompilation(codeHash, 'java')

  if (cachedClassPath) {
   console.log("✅ Using cached Java compilation")
   // Copy cached class file
   await fs.copyFile(cachedClassPath, classFilePath)
   cleanupFiles(filePath, javaFilePath)
  } else {
   // Compile with execFile for better performance
   await new Promise((resolve, reject) => {
    const javac = execFile('javac', [javaFilePath], { timeout: 15000 }, (err, stdout, stderr) => {
     if (err) {
      cleanupFiles(filePath, javaFilePath)
      return reject(new Error(stderr || err.message))
     }
     resolve()
    })
   })

   // Cache the compiled class
   await cacheCompilation('java', javaCode, classFilePath)
   cleanupFiles(filePath, javaFilePath)
  }

  console.log("✅ Java compilation successful, running...")

  // Execute with streaming I/O
  const child = execFile('java', ['-cp', tempDir, className], {
   timeout: 10000,
   maxBuffer: 1024 * 1024 * 10 // 10MB buffer
  })

  let stdout = ''
  let stderr = ''

  if (inputPath) {
   const inputStream = fs.createReadStream(inputPath)
   inputStream.pipe(child.stdin)
  }

  child.stdout.on('data', (data) => {
   stdout += data.toString()
  })

  child.stderr.on('data', (data) => {
   stderr += data.toString()
  })

  child.on('close', (code, signal) => {
   const endTime = Date.now()
   console.log(`✅ Java execution completed in ${endTime - startTime}ms`)

   cleanupFiles(inputPath, classFilePath)

   if (code !== 0 && code !== null) {
    if (signal === 'SIGTERM' || code === 'ETIMEDOUT') {
     return res.json({ output: `Execution Error: Program timed out\n${stdout}\n${stderr}` })
    }
    return res.json({ output: `Runtime Error (exit code ${code}):\n${stdout}\n${stderr}` })
   }

   const output = stdout || stderr || "Program executed successfully (no output)"
   res.json({ output: output })
  })

  child.on('error', (err) => {
   console.error(`❌ Java execution error:`, err)
   cleanupFiles(inputPath, classFilePath)
   res.json({ output: `Execution Error: ${err.message}` })
  })

 } catch (error) {
  const endTime = Date.now()
  console.log(`❌ Java execution failed in ${endTime - startTime}ms`)
  cleanupFiles(filePath, inputPath, javaFilePath, classFilePath)
  res.json({ output: `Error:\n${error.message}` })
 }
}

function cleanupFiles(...files) {
 files.forEach(file => {
  if (file && fs.existsSync(file)) {
   try {
    fs.unlinkSync(file)
   } catch (e) {
    console.warn(`Failed to cleanup file ${file}:`, e.message)
   }
  }
 })
}

const server = app.listen(5000, () => {
 console.log("🚀 CodeCraft Server running on port 5000")
 console.log("🌐 Frontend: http://localhost:5000")
 console.log("🔗 WebSocket: ws://localhost:5001")
})

// WebSocket server for interactive execution
const wss = new WebSocket.Server({ server, path: '/ws' })

wss.on('connection', (ws) => {
 console.log('🔗 WebSocket client connected')

 // Initialize WebSocket properties
 ws.currentProcess = null
 ws.tempFiles = []

 ws.on('message', (message) => {
  try {
   const data = JSON.parse(message)
   if (data.type === 'run') {
    handleRun(ws, data)
   } else if (data.type === 'input') {
    handleInput(ws, data.input)
   }
  } catch (err) {
   console.error('❌ WS message error:', err)
   ws.send(JSON.stringify({ type: 'error', message: 'Invalid message format' }))
  }
 })

 ws.on('close', () => {
  console.log('🔌 WebSocket client disconnected')
  cleanupWebSocketProcess(ws)
 })

 ws.on('error', (error) => {
  console.error('WebSocket error:', error)
  cleanupWebSocketProcess(ws)
 })
})

function cleanupWebSocketProcess(ws) {
 if (ws.currentProcess) {
  try {
   console.log('🛑 Killing process for WebSocket cleanup');
   // Force kill the process and all its children
   if (process.platform === 'win32') {
    // On Windows, use taskkill to kill the process tree
    exec(`taskkill /PID ${ws.currentProcess.pid} /T /F`, (err) => {
     if (err) console.warn('Failed to taskkill process:', err.message);
    });
   } else {
    // On Unix-like systems
    ws.currentProcess.kill('SIGKILL');
   }
   ws.currentProcess = null;
  } catch (e) {
   console.warn('Failed to kill process:', e.message);
  }
 }

 // Clean up temp files associated with this WebSocket
 if (ws.tempFiles) {
  ws.tempFiles.forEach(file => {
   if (fs.existsSync(file)) {
    try {
     fs.unlinkSync(file);
    } catch (e) {
     console.warn(`Failed to cleanup WS temp file ${file}:`, e.message);
    }
   }
  });
  ws.tempFiles = [];
 }

 // Reset WebSocket state
 ws.currentProcess = null;
 ws.tempFiles = [];
}

function handleRun(ws, data) {
 const { code, language } = data

 console.log("🚀 Interactive run:", language, "Length:", code ? code.length : 0)

 if (!code || !language) {
  ws.send(JSON.stringify({ type: 'error', message: 'Code and language are required' }))
  return
 }

 // Kill any existing process before starting a new one
 cleanupWebSocketProcess(ws)

 const uniqueId = generateUniqueId()
 ws.tempFiles = []

 let filePath

 switch (language) {
  case "cpp":
   filePath = path.join(tempDir, `code_${uniqueId}.cpp`)
   break
  case "python":
   filePath = path.join(tempDir, `code_${uniqueId}.py`)
   break
  case "javascript":
   filePath = path.join(tempDir, `code_${uniqueId}.js`)
   break
  case "java":
   filePath = path.join(tempDir, `Main_${uniqueId}.java`)
   break
  default:
   ws.send(JSON.stringify({ type: 'error', message: `Unsupported language '${language}'` }))
   return
 }

 try {
  fs.writeFileSync(filePath, code)
  ws.tempFiles.push(filePath)
  console.log("📝 Code written to file:", filePath)
 } catch (writeErr) {
  console.error("❌ File write error:", writeErr)
  ws.send(JSON.stringify({ type: 'error', message: 'Failed to write code file' }))
  return
 }

 // Execute based on language
 switch (language) {
  case "cpp":
   runInteractiveCpp(ws, filePath, uniqueId)
   break
  case "python":
   runInteractivePython(ws, filePath, uniqueId)
   break
  case "javascript":
   runInteractiveJavaScript(ws, code, uniqueId)
   break
  case "java":
   runInteractiveJava(ws, filePath, uniqueId)
   break
 }
}

function handleInput(ws, input) {
 if (ws.currentProcess && ws.currentProcess.stdin && !ws.currentProcess.stdin.destroyed) {
  try {
   ws.currentProcess.stdin.write(input + '\n')
  } catch (e) {
   console.warn('Failed to write input to process:', e.message)
   // If we can't write to stdin, the process might be dead
   cleanupWebSocketProcess(ws)
  }
 }
}

function runInteractiveCpp(ws, filePath, uniqueId) {
 const exePath = path.join(tempDir, `program_${uniqueId}.exe`)
 ws.tempFiles.push(exePath)

 exec(`g++ "${filePath}" -o "${exePath}"`, { timeout: 5000 }, (compileErr) => {
  if (compileErr) {
   ws.send(JSON.stringify({ type: 'output', data: `Compilation Error:\n${compileErr.stderr || compileErr.message}\n` }))
   cleanupWebSocketProcess(ws)
   return
  }

  ws.send(JSON.stringify({ type: 'output', data: 'Program compiled successfully. Running...\n' }))

  const process = spawn(exePath, [], {
   stdio: ['pipe', 'pipe', 'pipe'],
   detached: false // Keep process attached to parent
  })
  ws.currentProcess = process

  let timeoutId

  // Set a timeout to kill the process if it runs too long
  const setTimeout = () => {
   timeoutId = global.setTimeout(() => {
    if (process && !process.killed) {
     console.log('⏰ Process timed out, killing...')
     process.kill('SIGKILL')
     ws.send(JSON.stringify({ type: 'output', data: '\nProgram timed out and was stopped.\n' }))
     cleanupWebSocketProcess(ws)
     // Close WebSocket on timeout
     setTimeout(() => {
      if (ws.readyState === WebSocket.OPEN) {
       ws.close()
      }
     }, 100)
    }
   }, 5000) // 5 seconds timeout
  }
  setTimeout()

  process.stdout.on('data', (data) => {
   // Reset timeout on activity
   if (timeoutId) {
    global.clearTimeout(timeoutId)
    setTimeout()
   }
   ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
  })

  process.stderr.on('data', (data) => {
   // Reset timeout on activity
   if (timeoutId) {
    global.clearTimeout(timeoutId)
    setTimeout()
   }
   ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
  })

  process.on('close', (code, signal) => {
   if (timeoutId) global.clearTimeout(timeoutId)
   ws.send(JSON.stringify({ type: 'output', data: `\nProgram exited with code ${code}\n` }))
   cleanupWebSocketProcess(ws)
   // Close the WebSocket connection after process completion
   setTimeout(() => {
    if (ws.readyState === WebSocket.OPEN) {
     ws.close()
    }
   }, 0) // Immediate close to ensure output is sent
  })

  process.on('error', (err) => {
   if (timeoutId) global.clearTimeout(timeoutId)
   ws.send(JSON.stringify({ type: 'output', data: `Error: ${err.message}\n` }))
   cleanupWebSocketProcess(ws)
   // Close WebSocket on error too
   setTimeout(() => {
    if (ws.readyState === WebSocket.OPEN) {
     ws.close()
    }
   }, 100)
  })

  // Handle stdin end
  process.stdin.on('error', (err) => {
   console.warn('Stdin error:', err.message)
  })
 })
}

function runInteractivePython(ws, filePath, uniqueId) {
 ws.send(JSON.stringify({ type: 'output', data: 'Running Python code...\n' }))

 const process = spawn('python', [filePath], {
  stdio: ['pipe', 'pipe', 'pipe'],
  detached: false
 })
 ws.currentProcess = process

 let timeoutId

 // Set a timeout to kill the process if it runs too long
 const setTimeout = () => {
  timeoutId = global.setTimeout(() => {
   if (process && !process.killed) {
    console.log('⏰ Python process timed out, killing...')
    process.kill('SIGKILL')
    ws.send(JSON.stringify({ type: 'output', data: '\nProgram timed out and was stopped.\n' }))
    cleanupWebSocketProcess(ws)
    // Close WebSocket on timeout
    setTimeout(() => {
     if (ws.readyState === WebSocket.OPEN) {
      ws.close()
     }
    }, 100)
   }
  }, 5000) // 5 seconds timeout
 }
 setTimeout()

 process.stdout.on('data', (data) => {
  // Reset timeout on activity
  if (timeoutId) {
   global.clearTimeout(timeoutId)
   setTimeout()
  }
  ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
 })

 process.stderr.on('data', (data) => {
  // Reset timeout on activity
  if (timeoutId) {
   global.clearTimeout(timeoutId)
   setTimeout()
  }
  ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
 })

 process.on('close', (code, signal) => {
  if (timeoutId) global.clearTimeout(timeoutId)
  ws.send(JSON.stringify({ type: 'output', data: `\nProgram exited with code ${code}\n` }))
  cleanupWebSocketProcess(ws)
  // Close the WebSocket connection after process completion
  setTimeout(() => {
   if (ws.readyState === WebSocket.OPEN) {
    ws.close()
   }
  }, 0) // Immediate close to ensure output is sent
 })

 process.on('error', (err) => {
  if (timeoutId) global.clearTimeout(timeoutId)
  ws.send(JSON.stringify({ type: 'output', data: `Error: ${err.message}\n` }))
  cleanupWebSocketProcess(ws)
  // Close WebSocket on error too
  setTimeout(() => {
   if (ws.readyState === WebSocket.OPEN) {
    ws.close()
   }
  }, 100)
 })

 // Handle stdin end
 process.stdin.on('error', (err) => {
  console.warn('Stdin error:', err.message)
 })
}

function runInteractiveJavaScript(ws, code, uniqueId) {
 ws.send(JSON.stringify({ type: 'output', data: 'Running JavaScript code...\n' }))

 try {
  let output = ''

  const mockConsole = {
   log: (...args) => {
    const line = args.map(arg => typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)).join(' ') + '\n'
    output += line
    ws.send(JSON.stringify({ type: 'output', data: line }))
   },
   error: (...args) => {
    const line = 'Error: ' + args.map(arg => typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)).join(' ') + '\n'
    output += line
    ws.send(JSON.stringify({ type: 'output', data: line }))
   },
   warn: (...args) => {
    const line = 'Warning: ' + args.map(arg => typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)).join(' ') + '\n'
    output += line
    ws.send(JSON.stringify({ type: 'output', data: line }))
   }
  }

  // For JavaScript, we can't really do interactive input like other languages
  // But we can simulate basic execution
  const wrappedCode = `
   (function(console) {
    global.console = console;
    try {
     ${code}
    } catch (err) {
     console.error('Runtime Error:', err.message);
    }
   })(mockConsole);
  `

  eval(wrappedCode)

  ws.send(JSON.stringify({ type: 'output', data: '\nProgram finished.\n' }))
  // Close the WebSocket connection after JavaScript execution
  setTimeout(() => {
   if (ws.readyState === WebSocket.OPEN) {
    ws.close()
   }
  }, 0) // Immediate close to ensure output is sent

 } catch (error) {
  ws.send(JSON.stringify({ type: 'output', data: `Error:\n${error.message}\n` }))
  // Close WebSocket on error too
  setTimeout(() => {
   if (ws.readyState === WebSocket.OPEN) {
    ws.close()
   }
  }, 100)
 }
}

function runInteractiveJava(ws, filePath, uniqueId) {
 const className = `Main_${uniqueId}`
 const javaFilePath = path.join(tempDir, `${className}.java`)
 ws.tempFiles.push(javaFilePath)

 try {
  let javaCode = fs.readFileSync(filePath, 'utf8')
  javaCode = javaCode.replace(/public class Main/, `public class ${className}`)
  fs.writeFileSync(javaFilePath, javaCode)
 } catch (err) {
  ws.send(JSON.stringify({ type: 'output', data: `File Error: ${err.message}\n` }))
  cleanupWebSocketProcess(ws)
  return
 }

 exec(`javac "${javaFilePath}"`, { timeout: 5000 }, (compileErr) => {
  if (compileErr) {
   ws.send(JSON.stringify({ type: 'output', data: `Compilation Error:\n${compileErr.stderr || compileErr.message}\n` }))
   cleanupWebSocketProcess(ws)
   return
  }

  ws.send(JSON.stringify({ type: 'output', data: 'Program compiled successfully. Running...\n' }))

  const classFile = path.join(tempDir, `${className}.class`)
  ws.tempFiles.push(classFile)

  const process = spawn('java', ['-cp', tempDir, className], {
   stdio: ['pipe', 'pipe', 'pipe'],
   detached: false
  })
  ws.currentProcess = process

  let timeoutId

  // Set a timeout to kill the process if it runs too long
  const setTimeout = () => {
   timeoutId = global.setTimeout(() => {
    if (process && !process.killed) {
     console.log('⏰ Java process timed out, killing...')
     process.kill('SIGKILL')
     ws.send(JSON.stringify({ type: 'output', data: '\nProgram timed out and was stopped.\n' }))
     cleanupWebSocketProcess(ws)
     // Close WebSocket on timeout
     setTimeout(() => {
      if (ws.readyState === WebSocket.OPEN) {
       ws.close()
      }
     }, 100)
    }
   }, 5000) // 5 seconds timeout
  }
  setTimeout()

  process.stdout.on('data', (data) => {
   // Reset timeout on activity
   if (timeoutId) {
    global.clearTimeout(timeoutId)
    setTimeout()
   }
   ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
  })

  process.stderr.on('data', (data) => {
   // Reset timeout on activity
   if (timeoutId) {
    global.clearTimeout(timeoutId)
    setTimeout()
   }
   ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
  })

  process.on('close', (code, signal) => {
   if (timeoutId) global.clearTimeout(timeoutId)
   ws.send(JSON.stringify({ type: 'output', data: `\nProgram exited with code ${code}\n` }))
   cleanupWebSocketProcess(ws)
   // Close the WebSocket connection after process completion
   setTimeout(() => {
    if (ws.readyState === WebSocket.OPEN) {
     ws.close()
    }
   }, 0) // Immediate close to ensure output is sent
  })

  process.on('error', (err) => {
   if (timeoutId) global.clearTimeout(timeoutId)
   ws.send(JSON.stringify({ type: 'output', data: `Error: ${err.message}\n` }))
   cleanupWebSocketProcess(ws)
   // Close WebSocket on error too
   setTimeout(() => {
    if (ws.readyState === WebSocket.OPEN) {
     ws.close()
    }
   }, 100)
  })

  // Handle stdin end
  process.stdin.on('error', (err) => {
   console.warn('Stdin error:', err.message)
  })
 })
}

// Periodic cleanup of orphaned temp files (every 5 minutes)
setInterval(() => {
 console.log('🧹 Running periodic cleanup...')
 try {
  const files = fs.readdirSync(tempDir)
  const now = Date.now()
  let cleanedCount = 0

  files.forEach(file => {
   const filePath = path.join(tempDir, file)
   try {
    const stats = fs.statSync(filePath)
    // Delete files older than 10 minutes
    if (now - stats.mtime.getTime() > 10 * 60 * 1000) {
     fs.unlinkSync(filePath)
     cleanedCount++
    }
   } catch (err) {
    console.warn(`Failed to check/clean file ${file}:`, err.message)
   }
  })

  if (cleanedCount > 0) {
   console.log(`🗑️ Cleaned up ${cleanedCount} orphaned temp files`)
  }
 } catch (err) {
  console.warn('Periodic cleanup error:', err.message)
 }
}, 5 * 60 * 1000) // 5 minutes

wss.on('connection', (ws) => {
 console.log('🔗 WebSocket client connected')

 ws.on('message', (message) => {
  try {
   const data = JSON.parse(message)
   if (data.type === 'run') {
    handleRun(ws, data)
   } else if (data.type === 'input') {
    handleInput(ws, data.input)
   }
  } catch (err) {
   console.error('❌ WS message error:', err)
  }
 })

 ws.on('close', () => {
  console.log('🔌 WebSocket client disconnected')
  cleanupWebSocketProcess(ws)
 })
})

function handleRun(ws, data) {
 const { code, language } = data

 console.log("🚀 Interactive run:", language, "Length:", code ? code.length : 0)

 if (!code || !language) {
  ws.send(JSON.stringify({ type: 'error', message: 'Code and language are required' }))
  return
 }

 // Kill any existing process before starting a new one
 if (ws.currentProcess) {
  ws.currentProcess.kill('SIGKILL')
  ws.currentProcess = null
  console.log("🛑 Killed previous running process")
 }

 // Clean up any existing temp files
 if (ws.tempFiles && ws.tempFiles.length > 0) {
  ws.tempFiles.forEach(file => {
   try {
    if (fs.existsSync(file)) {
     fs.unlinkSync(file)
    }
   } catch (err) {
    console.warn('Failed to clean up temp file:', file, err.message)
   }
  })
  ws.tempFiles = []
 }

 const uniqueId = Date.now() + '_' + Math.random().toString(36).substr(2, 9)
 let filePath

 switch (language) {
  case "cpp":
   filePath = path.join(tempDir, `code_${uniqueId}.cpp`)
   break
  case "python":
   filePath = path.join(tempDir, `code_${uniqueId}.py`)
   break
  case "javascript":
   filePath = path.join(tempDir, `code_${uniqueId}.js`)
   break
  case "java":
   filePath = path.join(tempDir, `Main_${uniqueId}.java`)
   break
  default:
   ws.send(JSON.stringify({ type: 'error', message: `Unsupported language '${language}'` }))
   return
 }

 try {
  fs.writeFileSync(filePath, code)
  console.log("📝 Code written to file:", filePath)
 } catch (writeErr) {
  console.error("❌ File write error:", writeErr)
  ws.send(JSON.stringify({ type: 'error', message: 'Failed to write code file' }))
  return
 }

 // Execute based on language
 switch (language) {
  case "cpp":
   runInteractiveCpp(ws, filePath, uniqueId)
   break
  case "python":
   runInteractivePython(ws, filePath, uniqueId)
   break
  case "javascript":
   runInteractiveJavaScript(ws, code, uniqueId)
   break
  case "java":
   runInteractiveJava(ws, filePath, uniqueId)
   break
 }
}

function handleInput(ws, input) {
 if (ws.currentProcess && ws.currentProcess.stdin && !ws.currentProcess.stdin.destroyed) {
  try {
   if (input === '\x04') { // Ctrl+D to end input
    ws.currentProcess.stdin.end()
   } else {
    ws.currentProcess.stdin.write(input + '\n')
   }
  } catch (err) {
   console.warn('Failed to write to stdin:', err.message)
  }
 }
}

function runInteractiveCpp(ws, filePath) {
 const exePath = path.join(tempDir, `program_${Date.now()}.exe`)

 exec(`g++ "${filePath}" -o "${exePath}"`, { timeout: 10000 }, (compileErr) => {
  if (compileErr) {
   ws.send(JSON.stringify({ type: 'output', data: `Compilation Error:\n${compileErr.stderr || compileErr.message}\n` }))
   return
  }

  ws.send(JSON.stringify({ type: 'output', data: 'Program compiled successfully. Running...\n' }))

  const process = spawn(exePath, [], { stdio: ['pipe', 'pipe', 'pipe'] })
  ws.currentProcess = process

  // Set a timeout to kill the process if it runs too long
  const timeout = setTimeout(() => {
   if (process && !process.killed) {
    process.kill()
    ws.send(JSON.stringify({ type: 'output', data: '\nProgram timed out and was stopped.\n' }))
   }
  }, 10000) // 10 seconds timeout

  process.stdout.on('data', (data) => {
   ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
  })

  process.stderr.on('data', (data) => {
   ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
  })

  process.on('close', (code) => {
   clearTimeout(timeout)
   ws.send(JSON.stringify({ type: 'output', data: `\nProgram exited with code ${code}\n` }))
   try { fs.unlinkSync(exePath) } catch (e) {}
   ws.currentProcess = null
  })

  process.on('error', (err) => {
   clearTimeout(timeout)
   ws.send(JSON.stringify({ type: 'output', data: `Error: ${err.message}\n` }))
   try { fs.unlinkSync(exePath) } catch (e) {}
   ws.currentProcess = null
  })
 })
}

function runInteractivePython(ws, filePath) {
 ws.send(JSON.stringify({ type: 'output', data: 'Running Python code...\n' }))

 const process = spawn('python', [filePath], { stdio: ['pipe', 'pipe', 'pipe'] })
 ws.currentProcess = process

 // Set a timeout to kill the process if it runs too long
 const timeout = setTimeout(() => {
  if (process && !process.killed) {
   process.kill()
   ws.send(JSON.stringify({ type: 'output', data: '\nProgram timed out and was stopped.\n' }))
  }
 }, 10000) // 10 seconds timeout

 process.stdout.on('data', (data) => {
  ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
 })

 process.stderr.on('data', (data) => {
  ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
 })

 process.on('close', (code) => {
  clearTimeout(timeout)
  ws.send(JSON.stringify({ type: 'output', data: `\nProgram exited with code ${code}\n` }))
  ws.currentProcess = null
 })

 process.on('error', (err) => {
  clearTimeout(timeout)
  ws.send(JSON.stringify({ type: 'output', data: `Error: ${err.message}\n` }))
  ws.currentProcess = null
 })
}

function runInteractiveJavaScript(ws, code) {
 ws.send(JSON.stringify({ type: 'output', data: 'Running JavaScript code...\n' }))

 try {
  let output = ''

  const mockConsole = {
   log: (...args) => {
    output += args.map(arg => typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)).join(' ') + '\n'
   },
   error: (...args) => {
    output += 'Error: ' + args.map(arg => typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)).join(' ') + '\n'
   },
   warn: (...args) => {
    output += 'Warning: ' + args.map(arg => typeof arg === 'object' ? JSON.stringify(arg, null, 2) : String(arg)).join(' ') + '\n'
   }
  }

  const wrappedCode = `
   (function(console) {
    global.console = console;
    ${code}
   })(mockConsole);
  `

  eval(wrappedCode)

  ws.send(JSON.stringify({ type: 'output', data: output || 'Program executed successfully (no output)\n' }))
  ws.send(JSON.stringify({ type: 'output', data: '\nProgram finished.\n' }))

 } catch (error) {
  ws.send(JSON.stringify({ type: 'output', data: `Error:\n${error.message}\n` }))
 }
}

function runInteractiveJava(ws, filePath) {
 const className = `Main_${Date.now()}`
 const javaFilePath = path.join(tempDir, `${className}.java`)

 let javaCode = fs.readFileSync(filePath, 'utf8')
 javaCode = javaCode.replace(/public class Main/, `public class ${className}`)
 fs.writeFileSync(javaFilePath, javaCode)

 exec(`javac "${javaFilePath}"`, { timeout: 10000 }, (compileErr) => {
  if (compileErr) {
   ws.send(JSON.stringify({ type: 'output', data: `Compilation Error:\n${compileErr.stderr || compileErr.message}\n` }))
   try { fs.unlinkSync(javaFilePath) } catch (e) {}
   return
  }

  ws.send(JSON.stringify({ type: 'output', data: 'Program compiled successfully. Running...\n' }))

  const process = spawn('java', ['-cp', tempDir, className], { stdio: ['pipe', 'pipe', 'pipe'] })
  ws.currentProcess = process

  // Set a timeout to kill the process if it runs too long
  const timeout = setTimeout(() => {
   if (process && !process.killed) {
    process.kill()
    ws.send(JSON.stringify({ type: 'output', data: '\nProgram timed out and was stopped.\n' }))
   }
  }, 10000) // 10 seconds timeout

  process.stdout.on('data', (data) => {
   ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
  })

  process.stderr.on('data', (data) => {
   ws.send(JSON.stringify({ type: 'output', data: data.toString() }))
  })

  process.on('close', (code) => {
   clearTimeout(timeout)
   ws.send(JSON.stringify({ type: 'output', data: `\nProgram exited with code ${code}\n` }))
   try { fs.unlinkSync(javaFilePath) } catch (e) {}
   try { fs.unlinkSync(path.join(tempDir, `${className}.class`)) } catch (e) {}
   ws.currentProcess = null
  })

  process.on('error', (err) => {
   clearTimeout(timeout)
   ws.send(JSON.stringify({ type: 'output', data: `Error: ${err.message}\n` }))
   try { fs.unlinkSync(javaFilePath) } catch (e) {}
   try { fs.unlinkSync(path.join(tempDir, `${className}.class`)) } catch (e) {}
   ws.currentProcess = null
  })
 })
}
