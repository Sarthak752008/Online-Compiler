// Enhanced Online Compiler with Modern UI/UX

document.addEventListener('DOMContentLoaded', () => {
    console.log('🚀 CodeCraft Compiler Loaded');

    // Check if loaded from file://
    if (window.location.protocol === 'file:') {
        document.getElementById("output").innerText = "⚠️ Please access this page through http://localhost:5000 to run code.";
        return;
    }

    // DOM Elements
    const editor = document.getElementById("editor");
    const languageSelect = document.getElementById("language");
    const runBtn = document.getElementById("run");
    const runText = document.getElementById("runText");
    const loadingSpinner = document.getElementById("loadingSpinner");
    const statusIndicator = document.getElementById("statusIndicator");
    const themeToggle = document.getElementById("themeToggle");

    // Terminal
    const term = new Terminal({
        cursorBlink: true,
        theme: {
            background: '#1e1e1e',
            foreground: '#f8f8f2',
            cursor: '#f8f8f0'
        }
    });
    term.open(document.getElementById('terminal'));
    term.write('Welcome to CodeCraft Terminal! 🚀\r\n');

    // WebSocket
    let ws = null;
    let lastExecutionSucceeded = true;

    // Default code templates
    const codeTemplates = {
        cpp: `#include <iostream>
using namespace std;

int main() {
    cout << "Hello, CodeCraft!" << endl;
    return 0;
}`,
        python: `print("Hello, CodeCraft!")
print("Welcome to online Python compiler!")`,
        javascript: `console.log("Hello, CodeCraft!");
console.log("Welcome to online JavaScript compiler!");

// Example: Simple function
function greet(name) {
    return \`Hello, \${name}!\`;
}

console.log(greet("Developer"));`,
        java: `public class Main {
    public static void main(String[] args) {
        System.out.println("Hello, CodeCraft!");
        System.out.println("Welcome to online Java compiler!");
    }
}`
    };

    // Theme management
    let isDarkTheme = true;
    const savedTheme = localStorage.getItem('codecraft-theme');
    if (savedTheme) {
        isDarkTheme = savedTheme === 'dark';
        applyTheme();
    }

    themeToggle.addEventListener('click', () => {
        isDarkTheme = !isDarkTheme;
        applyTheme();
        localStorage.setItem('codecraft-theme', isDarkTheme ? 'dark' : 'light');
    });

    function applyTheme() {
        document.body.className = isDarkTheme ? '' : 'light-theme';
        const icon = themeToggle.querySelector('svg');
        if (isDarkTheme) {
            icon.innerHTML = `
                <circle cx="12" cy="12" r="5"></circle>
                <line x1="12" y1="1" x2="12" y2="3"></line>
                <line x1="12" y1="21" x2="12" y2="23"></line>
                <line x1="4.22" y1="4.22" x2="5.64" y2="5.64"></line>
                <line x1="18.36" y1="18.36" x2="19.78" y2="19.78"></line>
                <line x1="1" y1="12" x2="3" y2="12"></line>
                <line x1="21" y1="12" x2="23" y2="12"></line>
                <line x1="4.22" y1="19.78" x2="5.64" y2="18.36"></line>
                <line x1="18.36" y1="5.64" x2="19.78" y2="4.22"></line>
            `;
        } else {
            icon.innerHTML = `
                <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"></path>
            `;
        }
    }

    // Language change handler
    languageSelect.addEventListener("change", () => {
        const language = languageSelect.value;
        console.log('🌐 Language changed to:', language);

        updateStatus('Ready', 'success');
        editor.value = codeTemplates[language] || codeTemplates.cpp;

        // Animate editor
        editor.style.animation = 'none';
        setTimeout(() => {
            editor.style.animation = 'fadeInUp 0.3s ease-out';
        }, 10);
    });

    // Format code button
    document.getElementById("format").addEventListener("click", () => {
        const language = languageSelect.value;
        const code = editor.value;

        try {
            let formattedCode = code;

            if (language === 'cpp' || language === 'java') {
                // Basic C++/Java formatting
                formattedCode = formatCode(code, 'cpp');
            } else if (language === 'python') {
                formattedCode = formatCode(code, 'python');
            } else if (language === 'javascript') {
                formattedCode = formatCode(code, 'javascript');
            }

            editor.value = formattedCode;
            updateStatus('Code formatted', 'success');
        } catch (error) {
            updateStatus('Formatting failed', 'error');
        }
    });

    // Save code
    document.getElementById("save").addEventListener("click", () => {
        const code = editor.value;
        const language = languageSelect.value;
        const blob = new Blob([code], { type: 'text/plain' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `code.${getFileExtension(language)}`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
        updateStatus('Code saved', 'success');
    });

    // Load code
    document.getElementById("load").addEventListener("click", () => {
        const input = document.createElement('input');
        input.type = 'file';
        input.accept = '.cpp,.py,.js,.java,.txt';
        input.onchange = (e) => {
            const file = e.target.files[0];
            if (file) {
                const reader = new FileReader();
                reader.onload = (e) => {
                    editor.value = e.target.result;
                    // Try to detect language from file extension
                    const ext = file.name.split('.').pop().toLowerCase();
                    if (ext === 'cpp' || ext === 'cc') languageSelect.value = 'cpp';
                    else if (ext === 'py') languageSelect.value = 'python';
                    else if (ext === 'js') languageSelect.value = 'javascript';
                    else if (ext === 'java') languageSelect.value = 'java';
                    updateStatus('Code loaded', 'success');
                };
                reader.readAsText(file);
            }
        };
        input.click();
    });

    // Clear code
    document.getElementById("clear").addEventListener("click", () => {
        if (confirm('Are you sure you want to clear all code?')) {
            editor.value = '';
            term.clear();
            term.write('Welcome to CodeCraft Terminal! 🚀\r\n$ ');
            updateStatus('Cleared', 'success');
        }
    });

    // Run code
    runBtn.addEventListener("click", async () => {
        const code = editor.value.trim();
        const language = languageSelect.value;

        if (!code) {
            updateStatus('Please enter some code', 'error');
            return;
        }

        // Prevent multiple simultaneous runs
        if (runBtn.disabled) {
            updateStatus('Already running...', 'warning');
            return;
        }

        console.log('▶️ Running code interactively, language:', language, 'code length:', code.length);

        // Update UI for running state
        setRunningState(true);
        updateStatus('Running...', 'running');

        // Close any existing WebSocket connection
        if (ws && ws.readyState === WebSocket.OPEN) {
            console.log('🔌 Closing existing WebSocket connection');
            ws.close();
        }

        // Connect WebSocket
        ws = new WebSocket('ws://localhost:5000/ws');
        lastExecutionSucceeded = true;

        ws.onopen = () => {
            console.log('🔗 WS connected');
            term.write('\r\n$ Running ' + language + ' code...\r\n');
            ws.send(JSON.stringify({
                type: 'run',
                code: code,
                language: language
            }));
        };

        ws.onmessage = (event) => {
            const data = JSON.parse(event.data);
            if (data.type === 'output') {
                term.write(data.data.replace(/\n/g, '\r\n'));
            } else if (data.type === 'execution_result') {
                lastExecutionSucceeded = Boolean(data.success);

                if (data.output) {
                    term.write(data.output.replace(/\n/g, '\r\n'));
                }

                if (data.error) {
                    term.write((data.output ? '\r\n' : '') + 'Error: ' + data.error.replace(/\n/g, '\r\n') + '\r\n');
                }

                updateStatus(data.success ? 'Finished' : 'Execution failed', data.success ? 'success' : 'error');
            } else if (data.type === 'error') {
                lastExecutionSucceeded = false;
                term.write('Error: ' + (data.error || data.message || 'Unknown error') + '\r\n');
                setRunningState(false);
                updateStatus('Error', 'error');
            }
        };

        ws.onclose = () => {
            console.log('🔌 WS closed');
            setRunningState(false);
            updateStatus(lastExecutionSucceeded ? 'Finished' : 'Execution failed', lastExecutionSucceeded ? 'success' : 'error');
            term.write('\r\n$ ');
            ws = null; // Clear the WebSocket reference
        };

        ws.onerror = (error) => {
            console.error('WS error:', error);
            term.write('Connection error\r\n');
            setRunningState(false);
            updateStatus('Connection failed', 'error');
            lastExecutionSucceeded = false;
            ws = null; // Clear the WebSocket reference
        };

        // Add a timeout to force close the connection if it hangs
        setTimeout(() => {
            if (ws && ws.readyState === WebSocket.OPEN) {
                console.log('⏰ Forcing WebSocket close due to timeout');
                ws.close();
            }
        }, 10000); // 10 second timeout

        // Handle terminal input
        let currentLine = '';
        term.onData(data => {
            if (ws && ws.readyState === WebSocket.OPEN) {
                if (data === '\r' || data === '\n') {
                    ws.send(JSON.stringify({ type: 'input', input: currentLine }));
                    term.write('\r\n');
                    currentLine = '';
                } else if (data === '\x7f') { // Backspace
                    if (currentLine.length > 0) {
                        currentLine = currentLine.slice(0, -1);
                        term.write('\b \b');
                    }
                } else {
                    currentLine += data;
                    term.write(data);
                }
            }
        });
    });

    // Helper functions
    function setRunningState(isRunning) {
        runBtn.disabled = isRunning;
        loadingSpinner.style.display = isRunning ? 'inline-block' : 'none';
        runText.textContent = isRunning ? 'Running...' : 'Run Code';
    }

    function updateStatus(message, type) {
        statusIndicator.textContent = message;
        statusIndicator.className = `status-indicator status-${type}`;
    }

    function getFileExtension(language) {
        const extensions = {
            cpp: 'cpp',
            python: 'py',
            javascript: 'js',
            java: 'java'
        };
        return extensions[language] || 'txt';
    }

    function formatCode(code, language) {
        // Basic code formatting - you can enhance this
        let formatted = code;

        if (language === 'python') {
            // Basic Python formatting
            formatted = code.split('\n').map(line => line.trim()).join('\n');
        } else if (language === 'cpp' || language === 'java') {
            // Basic C++/Java formatting
            formatted = code
                .replace(/;/g, ';\n')
                .replace(/{/g, '{\n')
                .replace(/}/g, '\n}\n')
                .split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 0)
                .join('\n');
        } else if (language === 'javascript') {
            // Basic JS formatting
            formatted = code
                .replace(/;/g, ';\n')
                .replace(/{/g, '{\n')
                .replace(/}/g, '\n}\n')
                .split('\n')
                .map(line => line.trim())
                .filter(line => line.length > 0)
                .join('\n');
        }

        return formatted;
    }

    // Initialize
    updateStatus('Ready', 'success');
    console.log('✅ CodeCraft Compiler initialized successfully');
});