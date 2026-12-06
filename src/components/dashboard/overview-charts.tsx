"use client";

import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import type {
  MonthlyCashflowPoint,
  PropertyOccupancyStat,
} from "@/modules/reports/service";

interface OverviewChartsProps {
  occupancyByProperty: PropertyOccupancyStat[];
  monthlyCashflow: MonthlyCashflowPoint[];
  canViewFinance: boolean;
}

const TOOLTIP_STYLE = {
  borderRadius: "10px",
  border: "1px solid #e2e8f0",
  boxShadow: "0 4px 12px rgba(15, 23, 42, 0.08)",
  fontSize: "12px",
};

export function OverviewCharts({
  occupancyByProperty,
  monthlyCashflow,
  canViewFinance,
}: OverviewChartsProps) {
  return (
    <div
      className={`grid gap-4 ${canViewFinance ? "lg:grid-cols-2" : "grid-cols-1"}`}
    >
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Bed Occupancy by Property</CardTitle>
          <CardDescription>
            Live capacity split derived from BedAllocation and maintenance
            locks.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {occupancyByProperty.length === 0 ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              No properties available in your scope.
            </p>
          ) : (
            <div className="h-[270px] w-full">
              <ResponsiveContainer height={270} width="100%">
                <BarChart
                  data={occupancyByProperty}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid
                    stroke="#e2e8f0"
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis
                    dataKey="propertyName"
                    fontSize={12}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    axisLine={false}
                    fontSize={12}
                    tickLine={false}
                  />
                  <Tooltip contentStyle={TOOLTIP_STYLE} />
                  <Legend wrapperStyle={{ fontSize: "12px", paddingTop: 8 }} />
                  <Bar
                    dataKey="occupied"
                    fill="#065f46"
                    name="Occupied"
                    radius={[4, 4, 0, 0]}
                    stackId="beds"
                  />
                  <Bar
                    dataKey="reserved"
                    fill="#d97706"
                    name="Reserved"
                    stackId="beds"
                  />
                  <Bar
                    dataKey="vacant"
                    fill="#10b981"
                    name="Vacant"
                    stackId="beds"
                  />
                  <Bar
                    dataKey="maintenance"
                    fill="#64748b"
                    name="Maintenance"
                    stackId="beds"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </CardContent>
      </Card>

      {canViewFinance ? (
        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="text-base">
              Monthly Billed vs. Collected &amp; Expenses
            </CardTitle>
            <CardDescription>
              INR revenue collections, invoicing, and operating spend (excluding
              security deposits).
            </CardDescription>
          </CardHeader>
          <CardContent>
            {monthlyCashflow.length === 0 ? (
              <p className="py-12 text-center text-sm text-muted-foreground">
                No billing cycles, payments, or expenses recorded yet.
              </p>
            ) : (
              <div className="h-[270px] w-full">
                <ResponsiveContainer height={270} width="100%">
                  <BarChart
                    data={monthlyCashflow}
                    margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid
                      stroke="#e2e8f0"
                      strokeDasharray="3 3"
                      vertical={false}
                    />
                    <XAxis dataKey="month" fontSize={12} tickLine={false} />
                    <YAxis axisLine={false} fontSize={12} tickLine={false} />
                    <Tooltip contentStyle={TOOLTIP_STYLE} />
                    <Legend
                      wrapperStyle={{ fontSize: "12px", paddingTop: 8 }}
                    />
                    <Bar
                      dataKey="billed"
                      fill="#065f46"
                      name="Billed (INR)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="collected"
                      fill="#10b981"
                      name="Collected (INR)"
                      radius={[4, 4, 0, 0]}
                    />
                    <Bar
                      dataKey="expenses"
                      fill="#e11d48"
                      name="Expenses (INR)"
                      radius={[4, 4, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </div>
  );
}
