import React from 'react';
import Svg, { Path, Circle, Defs, ClipPath, Rect } from 'react-native-svg';

export const HistoryIcon: React.FC<{ color?: string }> = ({ color = '#0284c7' }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="10" stroke={color} strokeWidth={2} />
    <Path d="M12 6v6l4 2" stroke={color} strokeWidth={2} strokeLinecap="round" />
  </Svg>
);

export const CheckMarkIcon: React.FC<{ color?: string }> = ({ color = '#16a34a' }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path
      d="M5 13l4 4L19 7"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const Cube3DIcon: React.FC<{ color?: string }> = ({ color = '#ffffff' }) => (
  <Svg width={15} height={15} viewBox="0 0 24 24" fill="none">
    <Path
      d="M12 2l9 5v10l-9 5-9-5V7l9-5z"
      stroke={color}
      strokeWidth={2}
      strokeLinejoin="round"
    />
    <Path d="M12 22V12M21 7l-9 5-9-5" stroke={color} strokeWidth={1.8} />
  </Svg>
);

export const ChevronLeftIcon: React.FC<{ color?: string }> = ({ color = '#0f172a' }) => (
  <Svg width={18} height={18} viewBox="0 0 24 24" fill="none">
    <Path
      d="M15 18l-6-6 6-6"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const ProfileAvatar: React.FC<{ size?: number }> = ({ size = 112 }) => (
  <Svg width={size} height={size} viewBox="0 0 100 100">
    <Defs>
      <ClipPath id="adminAvatarClip">
        <Circle cx="50" cy="50" r="50" />
      </ClipPath>
    </Defs>
    <Rect x="0" y="0" width="100" height="100" rx="50" fill="#cbd5e1" />
    <Circle cx="50" cy="36" r="17" fill="#64748b" clipPath="url(#adminAvatarClip)" />
    <Path
      d="M16 96c2-20 16-32 34-32s32 12 34 32"
      fill="#64748b"
      clipPath="url(#adminAvatarClip)"
    />
  </Svg>
);

export const TermsDocIcon: React.FC<{ color?: string }> = ({ color = '#334155' }) => (
  <Svg width={19} height={19} viewBox="0 0 24 24" fill="none">
    <Path
      d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <Path
      d="M14 2v6h6M8 13h8M8 17h6"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const ChevronRightIcon: React.FC<{ color?: string }> = ({ color = '#64748b' }) => (
  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
    <Path
      d="M9 18l6-6-6-6"
      stroke={color}
      strokeWidth={2.2}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const LogoutArrowCircleIcon: React.FC<{ color?: string }> = ({ color = '#dc2626' }) => (
  <Svg width={20} height={20} viewBox="0 0 24 24" fill="none">
    <Circle cx="12" cy="12" r="9.5" stroke={color} strokeWidth={1.9} />
    <Path
      d="M8.5 12h7M12.5 9l3 3-3 3"
      stroke={color}
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);

export const CloseXIcon: React.FC<{ color?: string }> = ({ color = '#ffffff' }) => (
  <Svg width={17} height={17} viewBox="0 0 24 24" fill="none">
    <Path
      d="M18 6L6 18M6 6l12 12"
      stroke={color}
      strokeWidth={2.5}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  </Svg>
);
