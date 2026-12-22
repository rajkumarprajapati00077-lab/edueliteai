import { useEffect, useState } from "react";
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";

export const useSubscription = () => {
  const { user } = useAuth();
  const [active, setActive] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    if (!user) {
      setActive(false);
      setLoading(false);
      return;
    }

    const loadSubscription = async () => {
      setLoading(true);
      const { data, error } = await supabase
        .from("subscriptions")
        .select("status, expires_at")
        .eq("user_id", user.id);
      if (!cancelled) {
        if (error) {
          setActive(false);
          setLoading(false);
          return;
        }
        const now = Date.now();
        setActive(
          (data ?? []).some(
            (subscription) =>
              subscription.status === "active" &&
              (!subscription.expires_at || new Date(subscription.expires_at).getTime() > now),
          ),
        );
        setLoading(false);
      }
    };

    loadSubscription();
    const channel = supabase
      .channel(`subscription-${user.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "subscriptions",
          filter: `user_id=eq.${user.id}`,
        },
        () => loadSubscription(),
      )
      .subscribe();

    return () => {
      cancelled = true;
      supabase.removeChannel(channel);
    };
  }, [user]);

  return { active, loading };
};
