import Image from "next/image";

export function BrandLogo({ size = 29 }: { size?: number }) {
  return <Image src="/sync-hub-mark.svg" width={size} height={size} alt="" unoptimized />;
}
