"use client";

import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

export function RevenueBarChart({
  data,
  currency,
}: {
  data: Array<{ bucket: string; amountMajor: number }>;
  currency: "USD" | "INR";
}) {
  if (data.length === 0) {
    return (
      <p className="py-12 text-center text-xs text-neutral-500">
        No paid {currency} orders in this period yet.
      </p>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="bucket" stroke="#737373" fontSize={11} />
          <YAxis stroke="#737373" fontSize={11} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#141414",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: "12px",
              fontSize: "12px",
              color: "#fff",
            }}
            formatter={(value) => {
              const num = Number(value ?? 0);
              return [
                currency === "INR"
                  ? `₹${num.toLocaleString("en-IN")}`
                  : `$${num.toLocaleString("en-US")}`,
                `${currency} Revenue`,
              ];
            }}
          />
          <Bar
            dataKey="amountMajor"
            fill={currency === "USD" ? "#FF5416" : "#FB923C"}
            radius={[6, 6, 0, 0]}
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}

export function DownloadsAreaChart({
  data,
}: {
  data: Array<{ day: string; downloads: number; uniqueUsers: number }>;
}) {
  if (data.length === 0) {
    return (
      <p className="py-12 text-center text-xs text-neutral-500">
        No download activity recorded yet.
      </p>
    );
  }

  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data}>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="day" stroke="#737373" fontSize={11} />
          <YAxis stroke="#737373" fontSize={11} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#141414",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: "12px",
              fontSize: "12px",
              color: "#fff",
            }}
          />
          <Area
            type="monotone"
            dataKey="downloads"
            stroke="#FF5416"
            fill="rgba(255,84,22,0.22)"
            strokeWidth={2}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

export function FunnelBarChart({
  data,
}: {
  data: Array<{ stage: string; count: number }>;
}) {
  return (
    <div className="h-64 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data}>
          <CartesianGrid stroke="rgba(255,255,255,0.06)" vertical={false} />
          <XAxis dataKey="stage" stroke="#737373" fontSize={11} />
          <YAxis stroke="#737373" fontSize={11} />
          <Tooltip
            contentStyle={{
              backgroundColor: "#141414",
              border: "1px solid rgba(255,255,255,0.12)",
              borderRadius: "12px",
              fontSize: "12px",
              color: "#fff",
            }}
          />
          <Bar dataKey="count" fill="#FF5416" radius={[6, 6, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
