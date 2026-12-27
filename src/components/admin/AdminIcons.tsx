import type { SVGProps } from "react";

type IconProps = Omit<SVGProps<SVGSVGElement>, "viewBox" | "fill" | "children">;

function BaseIcon({ className, ...props }: IconProps) {
  return (
    <svg
      className={className ? `studio-icon ${className}` : "studio-icon"}
      width="16"
      height="16"
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="square"
      strokeLinejoin="miter"
      aria-hidden="true"
      {...props}
    />
  );
}

export function PlusIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 2.5V13.5M2.5 8H13.5" />
    </BaseIcon>
  );
}

export function TrashIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M2.5 4.25H13.5M6 4.25V2.5H10V4.25M4.25 4.25L4.75 13.5H11.25L11.75 4.25M6.75 6.75V11M9.25 6.75V11" />
    </BaseIcon>
  );
}

export function PinIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5.5 2.5H10.5M6.25 2.5L5.75 6.5L3.75 8.5V9.5H12.25V8.5L10.25 6.5L9.75 2.5M8 9.5V13.5" />
    </BaseIcon>
  );
}

export function GripIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M5.5 3.5H6.25M9.75 3.5H10.5M5.5 8H6.25M9.75 8H10.5M5.5 12.5H6.25M9.75 12.5H10.5" />
    </BaseIcon>
  );
}

export function ArrowUpIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 13V3.25M3.75 7.25L8 3L12.25 7.25" />
    </BaseIcon>
  );
}

export function ArrowDownIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 3V12.75M3.75 8.75L8 13L12.25 8.75" />
    </BaseIcon>
  );
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M13 8H3.25M7.25 3.75L3 8L7.25 12.25" />
    </BaseIcon>
  );
}

export function ArrowRightIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3 8H12.75M8.75 3.75L13 8L8.75 12.25" />
    </BaseIcon>
  );
}

export function ExternalIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6.5 3.5H12.5V9.5M12.25 3.75L4 12" />
    </BaseIcon>
  );
}

export function SearchIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <circle cx="7" cy="7" r="4.25" />
      <path d="M10.25 10.25L13.5 13.5" />
    </BaseIcon>
  );
}

export function UploadIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 10.5V2.75M4.5 6L8 2.5L11.5 6M2.5 10.5V13.25H13.5V10.5" />
    </BaseIcon>
  );
}

export function CloseIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3.5 3.5L12.5 12.5M12.5 3.5L3.5 12.5" />
    </BaseIcon>
  );
}

export function CheckIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M2.75 8.5L6.25 12L13.25 4.25" />
    </BaseIcon>
  );
}

export function ShieldIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 2L13 3.75V7.75C13 10.9 10.9 12.9 8 14C5.1 12.9 3 10.9 3 7.75V3.75L8 2Z" />
      <path d="M5.75 8L7.25 9.5L10.5 6.25" />
    </BaseIcon>
  );
}

export function EyeIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M1.75 8C3.2 5 5.45 3.5 8 3.5C10.55 3.5 12.8 5 14.25 8C12.8 11 10.55 12.5 8 12.5C5.45 12.5 3.2 11 1.75 8Z" />
      <circle cx="8" cy="8" r="2" />
    </BaseIcon>
  );
}

export function EyeOffIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M2.5 2.5L13.5 13.5M6.6 6.6A2 2 0 0 0 9.4 9.4M4.1 4.9C3.15 5.7 2.35 6.75 1.75 8C3.2 11 5.45 12.5 8 12.5C9.2 12.5 10.35 12.15 11.4 11.5M6.4 3.75C6.9 3.6 7.45 3.5 8 3.5C10.55 3.5 12.8 5 14.25 8C13.75 9.05 13.1 9.95 12.35 10.65" />
    </BaseIcon>
  );
}

export function RefreshIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M13 6.25A5.25 5.25 0 0 0 3.75 4.75L2.75 6M13.25 2.75V6.25H9.75M3 9.75A5.25 5.25 0 0 0 12.25 11.25L13.25 10M2.75 13.25V9.75H6.25" />
    </BaseIcon>
  );
}

export function CopyIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="5.5" y="5.5" width="7.5" height="7.5" />
      <path d="M3 10.5V3H10.5" />
    </BaseIcon>
  );
}

export function DownloadIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 2.5V10.25M4.5 7L8 10.5L11.5 7M2.5 11.5V13.5H13.5V11.5" />
    </BaseIcon>
  );
}

export function LogOutIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6.5 2.5H3V13.5H6.5M10.25 4.75L13.5 8L10.25 11.25M6 8H13.25" />
    </BaseIcon>
  );
}

export function GridIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <rect x="2.5" y="2.5" width="4.25" height="4.25" />
      <rect x="9.25" y="2.5" width="4.25" height="4.25" />
      <rect x="2.5" y="9.25" width="4.25" height="4.25" />
      <rect x="9.25" y="9.25" width="4.25" height="4.25" />
    </BaseIcon>
  );
}

export function ListIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M2.5 4H3.25M6 4H13.5M2.5 8H3.25M6 8H13.5M2.5 12H3.25M6 12H13.5" />
    </BaseIcon>
  );
}

export function AlertIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M8 2.25L14 13H2L8 2.25Z" />
      <path d="M8 6.5V9.5M8 11.4H8.02" />
    </BaseIcon>
  );
}

export function SlidersIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M2.5 4.5H5.5M8.5 4.5H13.5M5.5 3V6M2.5 11.5H9.5M12.5 11.5H13.5M9.5 10V13M2.5 8H13.5" />
    </BaseIcon>
  );
}

export function EditIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M10.75 2.5L13.5 5.25L5.75 13H3V10.25L10.75 2.5Z" />
      <path d="M9.25 4L12 6.75" />
    </BaseIcon>
  );
}

export function LinkIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M6.75 9.25L9.25 6.75M5.75 10.75L4.5 12A2.25 2.25 0 0 1 1.32 8.82M10.25 5.25L11.5 4A2.25 2.25 0 0 1 14.68 7.18" />
      <path d="M6.5 6L5 7.5A2.1 2.1 0 0 0 8 10.5L9.5 9M9.5 10L11 8.5A2.1 2.1 0 0 0 8 5.5L6.5 7" />
    </BaseIcon>
  );
}

export function ChartIcon(props: IconProps) {
  return (
    <BaseIcon {...props}>
      <path d="M3 13V8.5M8 13V3.5M13 13V6" />
      <path d="M1.75 13.5H14.25" />
    </BaseIcon>
  );
}
