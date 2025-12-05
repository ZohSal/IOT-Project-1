//ros2 launch rosbridge_server rosbridge_websocket_launch.xml

import React, { useState, useRef, useEffect, MouseEvent, TouchEvent } from 'react';
import { Circle, Home, Power, AlertTriangle, Keyboard } from 'lucide-react';
import * as ROSLIB from 'roslib';


interface JoystickPosition {
  x: number;
  y: number;
}

const IrobotController: React.FC = () => {
  console.log('IrobotController rendering...');
  
  const [connected, setConnected] = useState(false);
  const [robotStatus, setRobotStatus] = useState('Idle');
  const [joystickPos, setJoystickPos] = useState({ x: 0, y: 0 });
  const [isDragging, setIsDragging] = useState(false);
  const [speed, setSpeed] = useState(0.5);
  const [turnRate, setTurnRate] = useState(1.0);
  const [activeKey, setActiveKey] = useState<string>('');
  
  const joystickRef = useRef<HTMLDivElement | null>(null);
  const rosRef = useRef<any>(null);
  const cmdVelRef = useRef<any>(null);
  const dockGoalTopicRef = useRef<any>(null);
  const undockGoalTopicRef = useRef<any>(null);
  const publishIntervalRef = useRef<NodeJS.Timeout | null>(null);
  const pressedKeysRef = useRef<Set<string>>(new Set());
  
  // Key bindings matching the handwritten notes
  const moveBindings: { [key: string]: [number, number, number, number] } = {
    'i': [-1, 0, 0, 0],   // forward
    ',': [1, 0, 0, 0],    // backward
    '.': [0, 0, 0, 1],    // left (rotate left)
    'm': [0, 0, 0, -1],   // right (rotate right)
    'j': [0, 0, 0, -1],   // rotate right -> left
    'l': [0, 0, 0, 1],    // rotate left -> right
    'u': [-1, 0, 0, 1],    // right-left move (diagonal)
    'o': [-1, 0, 0, -1],   // left-right move (diagonal)
    'k': [0, 0, 0, 0],    // stop 
  };

  // Initialize ROS connection
  useEffect(() => {
    if (connected && !rosRef.current) {
      // Create ROS connection to Pi's rosbridge
      const ros = new ROSLIB.Ros({
        url: 'ws://192.168.1.219:9090'
      });

      ros.on('connection', () => {
        console.log('Connected to ROS');
        setRobotStatus('Connected to ROS');
      });

      ros.on('error', (err: any) => {
        console.error('ROS connection error:', err);
        setRobotStatus('Error: Connection failed');
        setConnected(false);
      });

      ros.on('close', () => {
        console.log('Disconnected from ROS');
        setRobotStatus('Disconnected');
        setConnected(false);
      });

      rosRef.current = ros;
      
      // Setup cmd_vel topic
      const cmdVel = new ROSLIB.Topic({
        ros: ros,
        name: '/cmd_vel',
        messageType: 'geometry_msgs/msg/Twist'
      });
      cmdVelRef.current = cmdVel;

      // In the useEffect, just setup the action clients (don't publish yet):
      // Setup dock/undock goal topics
      const dockGoalTopic = new ROSLIB.Topic({
        ros: ros,
        name: '/dock',
        messageType: 'irobot_create_msgs/action/Dock'
      });
      dockGoalTopicRef.current = dockGoalTopic;

      const undockGoalTopic = new ROSLIB.Topic({
        ros: ros,
        name: '/undock',
        messageType: 'irobot_create_msgs/action/Undock'
      });
      undockGoalTopicRef.current = undockGoalTopic;
    } else if (!connected && rosRef.current) {
      // Stop any ongoing publishing
      if (publishIntervalRef.current) {
        clearInterval(publishIntervalRef.current);
        publishIntervalRef.current = null;
      }
      
      // Disconnect ROS
      rosRef.current.close();
      rosRef.current = null;
      cmdVelRef.current = null;
      dockGoalTopicRef.current = null;
      undockGoalTopicRef.current = null;
    }

    return () => {
      if (publishIntervalRef.current) {
        clearInterval(publishIntervalRef.current);
      }
      if (rosRef.current) {
        rosRef.current.close();
      }
    };
  }, [connected]);

  // Start continuous publishing at 10Hz
  const startMoving = (linear: number, angular: number): void => {
    if (!connected || !cmdVelRef.current) return;
    
    // Stop any existing interval
    if (publishIntervalRef.current) {
      clearInterval(publishIntervalRef.current);
    }
    
    const twist = {
      linear: {
        x: linear,
        y: 0,
        z: 0
      },
      angular: {
        x: 0,
        y: 0,
        z: angular
      }
    };
    
    // Publish at 10Hz
    publishIntervalRef.current = setInterval(() => {
      cmdVelRef.current.publish(twist);
    }, 100);
  };

  // Stop publishing
  const stopMoving = (): void => {
    if (publishIntervalRef.current) {
      clearInterval(publishIntervalRef.current);
      publishIntervalRef.current = null;
    }
    
    if (cmdVelRef.current) {
      cmdVelRef.current.publish({
        linear: { x: 0, y: 0, z: 0 },
        angular: { x: 0, y: 0, z: 0 }
      });
    }
  };

  // Handle button press (for clickable keyboard buttons)
  const handleButtonPress = (key: string) => {
    if (key in moveBindings) {
      setActiveKey(key);
      const [x, y, z, th] = moveBindings[key];
      const linearVel = x * speed;
      const angularVel = th * turnRate;
      startMoving(linearVel, angularVel);
    }
  };

  const handleButtonRelease = () => {
    setActiveKey('');
    stopMoving();
  };

  // Handle keyboard input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const key = e.key;
      
      // Speed adjustments
      if (key === 'q') {
        setSpeed(s => Math.min(1000, s * 1.1));
        setTurnRate(t => Math.min(1000, t * 1.1));
        setRobotStatus('Speed increased by 10%');
        return;
      }
      if (key === 'z') {
        setSpeed(s => s * 0.9);
        setTurnRate(t => t * 0.9);
        setRobotStatus('Speed decreased by 10%');
        return;
      }
      if (key === 'w') {
        setSpeed(s => Math.min(1000, s * 1.1));
        setRobotStatus('Linear speed increased by 10%');
        return;
      }
      if (key === 'x') {
        setSpeed(s => s * 0.9);
        setRobotStatus('Linear speed decreased by 10%');
        return;
      }
      if (key === 'e') {
        setTurnRate(t => Math.min(1000, t * 1.1));
        setRobotStatus('Angular speed increased by 10%');
        return;
      }
      if (key === 'c') {
        setTurnRate(t => t * 0.9);
        setRobotStatus('Angular speed decreased by 10%');
        return;
      }

      // Movement commands
      if (key in moveBindings && !pressedKeysRef.current.has(key)) {
        pressedKeysRef.current.add(key);
        setActiveKey(key);
        const [x, y, z, th] = moveBindings[key];
        const linearVel = x * speed;
        const angularVel = th * turnRate;
        startMoving(linearVel, angularVel);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const key = e.key;
      if (key in moveBindings && pressedKeysRef.current.has(key)) {
        pressedKeysRef.current.delete(key);
        setActiveKey('');
        stopMoving()
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    window.addEventListener('keyup', handleKeyUp);

    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('keyup', handleKeyUp);
    };
  }, [connected, speed, turnRate]);

  // Handle joystick movement
  const handleJoystickMove = (e: MouseEvent<HTMLDivElement> | TouchEvent<HTMLDivElement>) => {
    if (!isDragging || !joystickRef.current) return;
    
    const rect = joystickRef.current.getBoundingClientRect();
    const centerX = rect.width / 2;
    const centerY = rect.height / 2;
    
    const clientX = 'touches' in e ? e.touches[0].clientX : e.clientX;
    const clientY = 'touches' in e ? e.touches[0].clientY : e.clientY;
    
    let x = clientX - rect.left - centerX;
    let y = clientY - rect.top - centerY;
    
    const distance = Math.sqrt(x * x + y * y);
    const maxDistance = centerX * 0.8;
    
    if (distance > maxDistance) {
      x = (x / distance) * maxDistance;
      y = (y / distance) * maxDistance;
    }
    
    setJoystickPos({ x, y });
    
    // Joystick up (negative y) = reverse (positive linear vel)
    // Joystick right (positive x) = turn left (positive angular vel)
    const linearVel = (y / maxDistance) * speed;
    const angularVel = (x / maxDistance) * turnRate;
    
    startMoving(linearVel, angularVel);
  };

  const handleJoystickEnd = () => {
    setIsDragging(false);
    setJoystickPos({ x: 0, y: 0 });
    stopMoving();
  };

  // Send action command
    const sendAction = (action: 'dock' | 'undock') => {
      if (!connected) return;
      const topic = action === 'dock' ? dockGoalTopicRef.current : undockGoalTopicRef.current;

    topic.publish({
      goal_id: { stamp: { sec: 0, nanosec: 0 }, id: '' },
      goal: {}
    });

    setRobotStatus(`${action}ing...`);
  };  

  // Emergency stop
  const emergencyStop = () => {
    if (!connected) return;
    
    stopMoving();
    setRobotStatus('EMERGENCY STOP');
  };

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-900 via-slate-800 to-slate-900 text-white p-4">
      {/* Header */}
      <div className="max-w-4xl mx-auto mb-6">
        <div className="flex items-center justify-between bg-slate-800/50 rounded-lg p-4 border border-slate-700">
          <div className="flex items-center gap-3">
            <Circle className={`w-3 h-3 ${connected ? 'fill-green-500 text-green-500' : 'fill-red-500 text-red-500'} animate-pulse`} />
            <h1 className="text-2xl font-bold">iRobot Controller</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className="text-sm text-slate-400">{robotStatus}</span>
            <button 
              onClick={() => setConnected(!connected)}
              className="px-4 py-2 bg-blue-600 hover:bg-blue-700 rounded-lg transition-colors text-sm font-medium"
            >
              {connected ? 'Disconnect' : 'Connect'}
            </button>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Virtual Joystick */}
        <div className="bg-slate-800/50 rounded-xl p-8 border border-slate-700">
          <h2 className="text-lg font-semibold mb-6 text-center">Movement Control (Joystick)</h2>
          
          <div className="flex justify-center">
            <div 
              ref={joystickRef}
              className="relative w-80 h-80 bg-slate-900 rounded-full border-4 border-slate-700 touch-none cursor-pointer"
              onMouseDown={() => setIsDragging(true)}
              onMouseMove={handleJoystickMove}
              onMouseUp={handleJoystickEnd}
              onMouseLeave={handleJoystickEnd}
              onTouchStart={() => setIsDragging(true)}
              onTouchMove={handleJoystickMove}
              onTouchEnd={handleJoystickEnd}
            >
              <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                <div className="w-px h-full bg-slate-700/50"></div>
                <div className="absolute w-full h-px bg-slate-700/50"></div>
              </div>
              
              <div 
                className="absolute w-20 h-20 bg-blue-500 rounded-full shadow-lg cursor-grab active:cursor-grabbing transition-colors hover:bg-blue-400"
                style={{
                  left: `calc(50% + ${joystickPos.x}px - 2.5rem)`,
                  top: `calc(50% + ${joystickPos.y}px - 2.5rem)`,
                }}
              >
                <div className="absolute inset-3 bg-blue-400 rounded-full"></div>
              </div>
              
              <div className="absolute top-4 left-1/2 -translate-x-1/2 text-sm font-medium text-slate-400">REVERSE</div>
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 text-sm font-medium text-slate-400">FORWARD</div>
              <div className="absolute left-4 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">RIGHT</div>
              <div className="absolute right-4 top-1/2 -translate-y-1/2 text-sm font-medium text-slate-400">LEFT</div>
            </div>
          </div>
        </div>

        {/* Keyboard Controls */}
        <div className="bg-slate-800/50 rounded-xl p-8 border border-slate-700">
          <div className="flex items-center gap-2 mb-6">
            <Keyboard className="w-5 h-5" />
            <h2 className="text-lg font-semibold">Keyboard Controls</h2>
          </div>
          
          <div className="space-y-4 text-sm">
            <div className="bg-slate-900/50 rounded-lg p-4">
              <h3 className="font-semibold mb-2 text-blue-400">Movement Keys</h3>
              <div className="space-y-2">
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress('i')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress('i')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === 'i' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >I</button>
                  <span className="text-xs text-slate-300">Forward</span>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress('.')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress('.')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === '.' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >.</button>
                  <span className="text-xs text-slate-300">Left (rotate)</span>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress('m')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress('m')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === 'm' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >M</button>
                  <span className="text-xs text-slate-300">Right (rotate)</span>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress('j')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress('j')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === 'j' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >J</button>
                  <span className="text-xs text-slate-300">Rotate right → left</span>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress('l')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress('l')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === 'l' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >L</button>
                  <span className="text-xs text-slate-300">Rotate left → right</span>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress('u')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress('u')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === 'u' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >U</button>
                  <span className="text-xs text-slate-300">Forward-left diagonal</span>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress('o')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress('o')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === 'o' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >O</button>
                  <span className="text-xs text-slate-300">Forward-right diagonal</span>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress(',')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress(',')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === ',' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >,</button>
                  <span className="text-xs text-slate-300">Backwards</span>
                </div>
                <div className="flex items-center gap-3">
                  <button 
                    onMouseDown={() => handleButtonPress('k')}
                    onMouseUp={handleButtonRelease}
                    onMouseLeave={handleButtonRelease}
                    onTouchStart={() => handleButtonPress('k')}
                    onTouchEnd={handleButtonRelease}
                    className={`px-3 py-2 rounded text-center w-12 font-bold transition-colors ${activeKey === 'k' ? 'bg-blue-600' : 'bg-slate-700 hover:bg-slate-600'}`}
                  >K</button>
                  <span className="text-xs text-slate-300">Stop</span>
                </div>
              </div>
            </div>

            <div className="bg-slate-900/50 rounded-lg p-4">
              <h3 className="font-semibold mb-2 text-green-400">Speed Controls</h3>
              <ul className="space-y-1 text-xs text-slate-300">
                <li><kbd className="px-2 py-1 bg-slate-700 rounded text-xs">Q</kbd> / <kbd className="px-2 py-1 bg-slate-700 rounded text-xs">Z</kbd> - All speeds ±10%</li>
                <li><kbd className="px-2 py-1 bg-slate-700 rounded text-xs">W</kbd> / <kbd className="px-2 py-1 bg-slate-700 rounded text-xs">X</kbd> - Linear speed ±10%</li>
                <li><kbd className="px-2 py-1 bg-slate-700 rounded text-xs">E</kbd> / <kbd className="px-2 py-1 bg-slate-700 rounded text-xs">C</kbd> - Angular speed ±10%</li>
              </ul>
            </div>

            <div className="bg-slate-900/50 rounded-lg p-4">
              <h3 className="font-semibold mb-2">Current Settings</h3>
              <div className="space-y-1 text-xs text-slate-300">
                <div className="flex justify-between">
                  <span>Linear Speed:</span>
                  <span className="font-mono text-blue-400">{speed.toFixed(2)} m/s</span>
                </div>
                <div className="flex justify-between">
                  <span>Angular Speed:</span>
                  <span className="font-mono text-blue-400">{turnRate.toFixed(2)} rad/s</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto mt-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
        
      </div>
    </div>
  );
};


export default IrobotController;