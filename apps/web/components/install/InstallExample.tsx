export function AndroidChromeExample() {
  return (
    <svg
      viewBox="0 0 320 160"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto">
      {/* Android phone frame */}
      <rect x="80" y="5" width="160" height="150" rx="10" fill="#1a1a1a" />
      <rect x="85" y="10" width="150" height="140" rx="5" fill="#f2f2f2" />

      {/* Chrome browser UI */}
      <rect x="85" y="10" width="150" height="25" rx="0" fill="#f0f0f0" />
      <rect x="95" y="17" width="100" height="10" rx="5" fill="#e0e0e0" />

      {/* Menu button */}
      <g transform="translate(215, 22)">
        <circle cx="0" cy="0" r="8" fill="#f0f0f0" />
        <circle cx="0" cy="-4" r="1" fill="#666" />
        <circle cx="0" cy="0" r="1" fill="#666" />
        <circle cx="0" cy="4" r="1" fill="#666" />
      </g>

      {/* Website content */}
      <rect
        x="95"
        y="45"
        width="130"
        height="15"
        rx="2"
        fill="#22c55e"
        opacity="0.8"
      />
      <rect x="95" y="65" width="130" height="8" rx="2" fill="#d1d5db" />
      <rect x="95" y="78" width="130" height="8" rx="2" fill="#d1d5db" />
      <rect x="95" y="91" width="130" height="8" rx="2" fill="#d1d5db" />

      {/* Install banner */}
      <rect x="85" y="110" width="150" height="40" rx="5" fill="#f0f0f0" />
      <rect x="95" y="120" width="90" height="10" rx="2" fill="#333" />
      <text x="140" y="128" fontSize="8" textAnchor="middle" fill="white">
        Install Deen Assistant
      </text>

      <rect x="195" y="120" width="30" height="20" rx="5" fill="#22c55e" />
      <text x="210" y="133" fontSize="8" textAnchor="middle" fill="white">
        Install
      </text>
    </svg>
  );
}

export function AndroidInstallPrompt() {
  return (
    <svg
      viewBox="0 0 320 160"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto">
      {/* Android phone frame */}
      <rect x="80" y="5" width="160" height="150" rx="10" fill="#1a1a1a" />
      <rect x="85" y="10" width="150" height="140" rx="5" fill="#f2f2f2" />

      {/* Chrome menu dropdown */}
      <rect
        x="135"
        y="30"
        width="100"
        height="100"
        rx="5"
        fill="white"
        stroke="#e0e0e0"
        strokeWidth="1"
      />
      <rect x="145" y="40" width="80" height="10" rx="2" fill="#f5f5f5" />
      <rect x="145" y="55" width="80" height="10" rx="2" fill="#f5f5f5" />
      <rect x="145" y="70" width="80" height="10" rx="2" fill="#f5f5f5" />

      {/* Install app option */}
      <rect
        x="145"
        y="85"
        width="80"
        height="15"
        rx="2"
        fill="#22c55e"
        opacity="0.2"
      />
      <g transform="translate(155, 92)">
        <path d="M-5,0 L5,0 M0,-5 L0,5" stroke="#22c55e" strokeWidth="2" />
      </g>
      <text x="185" y="94" fontSize="8" textAnchor="middle" fill="#22c55e">
        Install app
      </text>

      <rect x="145" y="105" width="80" height="10" rx="2" fill="#f5f5f5" />
    </svg>
  );
}


export function ChromeDesktopExample() {
  return (
    <svg
      viewBox="0 0 320 160"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto">
      {/* Browser window */}
      <rect x="10" y="10" width="300" height="140" rx="5" fill="#f0f0f0" />
      <rect x="10" y="10" width="300" height="25" rx="5" fill="#e0e0e0" />

      {/* Address bar */}
      <rect x="80" y="15" width="180" height="15" rx="7.5" fill="#f5f5f5" />
      <text x="100" y="26" fontSize="10" fill="#666">
        deen.chat
      </text>

      {/* Install icon in address bar */}
      <g transform="translate(240, 22.5)">
        <circle cx="0" cy="0" r="8" fill="#f5f5f5" />
        <path d="M-5,0 L5,0 M0,-5 L0,5" stroke="#22c55e" strokeWidth="2" />
      </g>

      {/* Website content */}
      <rect
        x="30"
        y="50"
        width="260"
        height="20"
        rx="2"
        fill="#22c55e"
        opacity="0.8"
      />
      <rect x="30" y="80" width="260" height="10" rx="2" fill="#d1d5db" />
      <rect x="30" y="100" width="260" height="10" rx="2" fill="#d1d5db" />
      <rect x="30" y="120" width="260" height="10" rx="2" fill="#d1d5db" />

      {/* Install prompt */}
      <g transform="translate(240, 60)">
        <rect
          x="-60"
          y="-20"
          width="120"
          height="70"
          rx="5"
          fill="white"
          stroke="#e0e0e0"
          strokeWidth="1"
        />
        <text x="0" y="-5" fontSize="10" textAnchor="middle" fill="#333">
          Install Deen Assistant?
        </text>
        <rect x="-50" y="10" width="40" height="20" rx="5" fill="#f5f5f5" />
        <text x="-30" y="23" fontSize="8" textAnchor="middle" fill="#666">
          Cancel
        </text>
        <rect x="10" y="10" width="40" height="20" rx="5" fill="#22c55e" />
        <text x="30" y="23" fontSize="8" textAnchor="middle" fill="white">
          Install
        </text>
      </g>
    </svg>
  );
}

export function EdgeDesktopExample() {
  return (
    <svg
      viewBox="0 0 320 160"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto">
      {/* Browser window */}
      <rect x="10" y="10" width="300" height="140" rx="5" fill="#f0f0f0" />
      <rect x="10" y="10" width="300" height="25" rx="5" fill="#e0e0e0" />

      {/* Address bar */}
      <rect x="80" y="15" width="180" height="15" rx="7.5" fill="#f5f5f5" />
      <text x="100" y="26" fontSize="10" fill="#666">
        deen.chat
      </text>

      {/* Install icon in address bar */}
      <g transform="translate(240, 22.5)">
        <circle cx="0" cy="0" r="8" fill="#f5f5f5" />
        <path d="M-5,0 L5,0 M0,-5 L0,5" stroke="#0078D7" strokeWidth="2" />
      </g>

      {/* Website content */}
      <rect
        x="30"
        y="50"
        width="260"
        height="20"
        rx="2"
        fill="#22c55e"
        opacity="0.8"
      />
      <rect x="30" y="80" width="260" height="10" rx="2" fill="#d1d5db" />
      <rect x="30" y="100" width="260" height="10" rx="2" fill="#d1d5db" />
      <rect x="30" y="120" width="260" height="10" rx="2" fill="#d1d5db" />

      {/* Menu dropdown */}
      <g transform="translate(270, 70)">
        <rect
          x="-40"
          y="-30"
          width="80"
          height="100"
          rx="5"
          fill="white"
          stroke="#e0e0e0"
          strokeWidth="1"
        />
        <rect x="-30" y="-20" width="60" height="10" rx="2" fill="#f5f5f5" />
        <rect x="-30" y="-5" width="60" height="10" rx="2" fill="#f5f5f5" />
        <rect x="-30" y="10" width="60" height="10" rx="2" fill="#f5f5f5" />

        {/* Apps option */}
        <rect
          x="-30"
          y="25"
          width="60"
          height="15"
          rx="2"
          fill="#0078D7"
          opacity="0.2"
        />
        <text x="0" y="34" fontSize="8" textAnchor="middle" fill="#0078D7">
          Apps
        </text>

        <rect x="-30" y="45" width="60" height="10" rx="2" fill="#f5f5f5" />
      </g>
    </svg>
  );
}

export function FirefoxDesktopExample() {
  return (
    <svg
      viewBox="0 0 320 160"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto">
      {/* Browser window */}
      <rect x="10" y="10" width="300" height="140" rx="5" fill="#f0f0f0" />
      <rect x="10" y="10" width="300" height="25" rx="5" fill="#e0e0e0" />

      {/* Address bar */}
      <rect x="80" y="15" width="180" height="15" rx="7.5" fill="#f5f5f5" />
      <text x="100" y="26" fontSize="10" fill="#666">
        deen.chat
      </text>

      {/* Menu button */}
      <g transform="translate(270, 22.5)">
        <rect x="-10" y="-7" width="20" height="14" rx="2" fill="#f5f5f5" />
        <line x1="-5" y1="-3" x2="5" y2="-3" stroke="#666" strokeWidth="1.5" />
        <line x1="-5" y1="0" x2="5" y2="0" stroke="#666" strokeWidth="1.5" />
        <line x1="-5" y1="3" x2="5" y2="3" stroke="#666" strokeWidth="1.5" />
      </g>

      {/* Website content */}
      <rect
        x="30"
        y="50"
        width="260"
        height="20"
        rx="2"
        fill="#22c55e"
        opacity="0.8"
      />
      <rect x="30" y="80" width="260" height="10" rx="2" fill="#d1d5db" />
      <rect x="30" y="100" width="260" height="10" rx="2" fill="#d1d5db" />
      <rect x="30" y="120" width="260" height="10" rx="2" fill="#d1d5db" />

      {/* Menu dropdown */}
      <g transform="translate(270, 70)">
        <rect
          x="-80"
          y="-30"
          width="120"
          height="100"
          rx="5"
          fill="white"
          stroke="#e0e0e0"
          strokeWidth="1"
        />
        <rect x="-70" y="-20" width="100" height="10" rx="2" fill="#f5f5f5" />
        <rect x="-70" y="-5" width="100" height="10" rx="2" fill="#f5f5f5" />
        <rect x="-70" y="10" width="100" height="10" rx="2" fill="#f5f5f5" />

        {/* More tools submenu */}
        <rect x="-70" y="25" width="100" height="15" rx="2" fill="#f5f5f5" />
        <text x="-20" y="34" fontSize="8" fill="#666">
          More tools
        </text>
        <text x="20" y="34" fontSize="8" fill="#666">
          ▶
        </text>

        <rect x="-70" y="45" width="100" height="10" rx="2" fill="#f5f5f5" />
      </g>

      {/* More tools submenu */}
      <g transform="translate(230, 95)">
        <rect
          x="-60"
          y="-20"
          width="120"
          height="60"
          rx="5"
          fill="white"
          stroke="#e0e0e0"
          strokeWidth="1"
        />
        <rect x="-50" y="-10" width="100" height="10" rx="2" fill="#f5f5f5" />
        <rect
          x="-50"
          y="5"
          width="100"
          height="15"
          rx="2"
          fill="#FF9500"
          opacity="0.2"
        />
        <text x="0" y="15" fontSize="8" textAnchor="middle" fill="#FF9500">
          Add to Desktop
        </text>
        <rect x="-50" y="25" width="100" height="10" rx="2" fill="#f5f5f5" />
      </g>
    </svg>
  );
}

export function IOSSafariExample() {
  return (
    <svg
      viewBox="0 0 320 160"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto">
      {/* iPhone frame */}
      <rect x="80" y="5" width="160" height="150" rx="20" fill="#1a1a1a" />
      <rect x="85" y="10" width="150" height="140" rx="15" fill="#f2f2f2" />

      {/* Safari browser UI */}
      <rect x="85" y="10" width="150" height="25" rx="8" fill="#f0f0f0" />
      <rect x="95" y="17" width="100" height="10" rx="5" fill="#e0e0e0" />
      <circle cx="215" cy="22" r="5" fill="#e0e0e0" />

      {/* Website content */}
      <rect
        x="95"
        y="45"
        width="130"
        height="15"
        rx="2"
        fill="#22c55e"
        opacity="0.8"
      />
      <rect x="95" y="65" width="130" height="8" rx="2" fill="#d1d5db" />
      <rect x="95" y="78" width="130" height="8" rx="2" fill="#d1d5db" />
      <rect x="95" y="91" width="130" height="8" rx="2" fill="#d1d5db" />

      {/* Share button */}
      <rect x="85" y="120" width="150" height="30" rx="5" fill="#f0f0f0" />
      <g transform="translate(155, 135)">
        <rect x="-40" y="-8" width="80" height="16" rx="8" fill="#e0e0e0" />
        <path
          d="M-5,-3 L0,-8 L5,-3 M0,-8 L0,5"
          stroke="#666"
          strokeWidth="2"
          fill="none"
        />
        <rect x="-20" y="-3" width="40" height="10" rx="2" fill="#f0f0f0" />
        <text x="0" y="4" fontSize="7" textAnchor="middle" fill="#666">
          Share
        </text>
      </g>

      {/* Add to Home Screen callout */}
      <g transform="translate(160, 105)">
        <path d="M0,0 L15,15 L-15,15 Z" fill="#22c55e" />
        <rect x="-40" y="15" width="80" height="25" rx="5" fill="#22c55e" />
        <text x="0" y="30" fontSize="8" textAnchor="middle" fill="white">
          Add to Home Screen
        </text>
      </g>
    </svg>
  );
}

export function IOSAddToHomeScreen() {
  return (
    <svg
      viewBox="0 0 320 160"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto">
      {/* iPhone frame */}
      <rect x="80" y="5" width="160" height="150" rx="20" fill="#1a1a1a" />
      <rect x="85" y="10" width="150" height="140" rx="15" fill="#f2f2f2" />

      {/* Add to Home Screen dialog */}
      <rect
        x="95"
        y="30"
        width="130"
        height="100"
        rx="10"
        fill="white"
        stroke="#e0e0e0"
        strokeWidth="1"
      />
      <rect
        x="105"
        y="40"
        width="110"
        height="15"
        rx="2"
        fill="#22c55e"
        opacity="0.8"
      />

      <rect x="125" y="65" width="70" height="10" rx="2" fill="#d1d5db" />
      <text x="160" y="73" fontSize="8" textAnchor="middle" fill="#666">
        Add to Home Screen
      </text>

      <rect x="105" y="85" width="110" height="1" fill="#e0e0e0" />

      <rect x="105" y="95" width="50" height="25" rx="5" fill="#f5f5f5" />
      <text x="130" y="110" fontSize="8" textAnchor="middle" fill="#666">
        Cancel
      </text>

      <rect x="165" y="95" width="50" height="25" rx="5" fill="#22c55e" />
      <text x="190" y="110" fontSize="8" textAnchor="middle" fill="white">
        Add
      </text>
    </svg>
  );
}

export function SafariMacOSExample() {
  return (
    <svg
      viewBox="0 0 320 160"
      xmlns="http://www.w3.org/2000/svg"
      className="w-full h-auto">
      {/* Browser window */}
      <rect x="10" y="10" width="300" height="140" rx="5" fill="#f0f0f0" />
      <rect x="10" y="10" width="300" height="25" rx="5" fill="#e0e0e0" />

      {/* Traffic lights */}
      <circle cx="25" cy="22.5" r="5" fill="#FF5F56" />
      <circle cx="40" cy="22.5" r="5" fill="#FFBD2E" />
      <circle cx="55" cy="22.5" r="5" fill="#27C93F" />

      {/* Address bar */}
      <rect x="80" y="15" width="180" height="15" rx="7.5" fill="#f5f5f5" />
      <text x="100" y="26" fontSize="10" fill="#666">
        deen.chat
      </text>

      {/* Website content */}
      <rect
        x="30"
        y="50"
        width="260"
        height="20"
        rx="2"
        fill="#22c55e"
        opacity="0.8"
      />
      <rect x="30" y="80" width="260" height="10" rx="2" fill="#d1d5db" />
      <rect x="30" y="100" width="260" height="10" rx="2" fill="#d1d5db" />
      <rect x="30" y="120" width="260" height="10" rx="2" fill="#d1d5db" />

      {/* File menu dropdown */}
      <g transform="translate(30, 60)">
        <rect
          x="-20"
          y="-20"
          width="100"
          height="120"
          rx="5"
          fill="white"
          stroke="#e0e0e0"
          strokeWidth="1"
        />
        <text x="30" y="-5" fontSize="10" textAnchor="middle" fill="#333">
          File
        </text>
        <line x1="-15" y1="0" x2="75" y2="0" stroke="#e0e0e0" strokeWidth="1" />

        <rect x="-15" y="5" width="90" height="15" rx="0" fill="transparent" />
        <text x="30" y="15" fontSize="8" textAnchor="middle" fill="#666">
          New Window
        </text>

        <rect x="-15" y="25" width="90" height="15" rx="0" fill="transparent" />
        <text x="30" y="35" fontSize="8" textAnchor="middle" fill="#666">
          New Tab
        </text>

        <rect x="-15" y="45" width="90" height="15" rx="0" fill="#f5f5f5" />
        <text x="30" y="55" fontSize="8" textAnchor="middle" fill="#666">
          Share
        </text>

        <rect x="40" y="45" width="15" height="15" rx="0" fill="#f5f5f5" />
        <text x="47" y="55" fontSize="8" textAnchor="middle" fill="#666">
          ▶
        </text>

        {/* Share submenu */}
        <g transform="translate(90, 50)">
          <rect
            x="-20"
            y="-20"
            width="100"
            height="60"
            rx="5"
            fill="white"
            stroke="#e0e0e0"
            strokeWidth="1"
          />

          <rect
            x="-15"
            y="-10"
            width="90"
            height="15"
            rx="0"
            fill="transparent"
          />
          <text x="30" y="0" fontSize="8" textAnchor="middle" fill="#666">
            Messages
          </text>

          <rect
            x="-15"
            y="10"
            width="90"
            height="15"
            rx="0"
            fill="transparent"
          />
          <text x="30" y="20" fontSize="8" textAnchor="middle" fill="#666">
            Mail
          </text>

          <rect
            x="-15"
            y="30"
            width="90"
            height="15"
            rx="0"
            fill="#22c55e"
            opacity="0.2"
          />
          <text x="30" y="40" fontSize="8" textAnchor="middle" fill="#22c55e">
            Add to Dock
          </text>
        </g>
      </g>
    </svg>
  );
}

