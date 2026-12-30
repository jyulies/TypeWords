Set WshShell = CreateObject("WScript.Shell")
WshShell.CurrentDirectory = "C:\Users\Jyuli\.gemini\antigravity\scratch\TypeWords"
WshShell.Run """C:\Program Files\nodejs\node.exe"" scripts\local-server.mjs", 0, False
