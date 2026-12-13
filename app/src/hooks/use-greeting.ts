import { useEffect, useState } from "react";
import { useTranslation } from "@/hooks/use-translation";

export const useCurrentGreeting = (): string => {
  const { t } = useTranslation();
  const [hour, setHour] = useState(() => new Date().getHours());

  // প্রতি মিনিটে সময় দেখে, স্ক্রিন খোলা থাকলেও গ্রিটিং বদলাবে
  useEffect(() => {
    const id = setInterval(() => setHour(new Date().getHours()), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  if (hour >= 5 && hour < 12) return t("home.greeting.morning");
  if (hour >= 12 && hour < 17) return t("home.greeting.afternoon");
  return t("home.greeting.evening");
};