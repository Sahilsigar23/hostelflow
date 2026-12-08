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
        <CardHeader>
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
            <div className="h-[260px] w-full">
              <ResponsiveContainer height={260} width="100%">
                <BarChart
                  data={occupancyByProperty}
                  margin={{ top: 8, right: 12, left: -16, bottom: 4 }}
                >
                  <CartesianGrid strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="propertyName" fontSize={12} />
                  <YAxis allowDecimals={false} fontSize={12} />
                  <Tooltip />
                  <Legend wrapperStyle={{ fontSize: "12px" }} />
                  <Bar
                    dataKey="occupied"
                    fill="#4f46e5"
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
          <CardHeader>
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
              <div className="h-[260px] w-full">
                <ResponsiveContainer height={260} width="100%">
                  <BarChart
                    data={monthlyCashflow}
                    margin={{ top: 8, right: 12, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="month" fontSize={12} />
                    <YAxis fontSize={12} />
                    <Tooltip />
                    <Legend wrapperStyle={{ fontSize: "12px" }} />
                    <Bar
                      dataKey="billed"
                      fill="#4f46e5"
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
                      fill="#ef4444"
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
