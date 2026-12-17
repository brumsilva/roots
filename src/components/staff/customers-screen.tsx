"use client";

import type { Route } from "next";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { Icon } from "@/components/brand/icons";
import { Chip } from "@/components/ui/bramble";
import { ApiError, NO_ANSWER, api } from "@/lib/api-client";
import { lastVisit } from "@/lib/format";
import type { CustomerFilter, CustomerListItem } from "@/lib/types";

const FILTERS: { key: CustomerFilter; label: string }[] = [
  { key: "all", label: "All" },
  { key: "regulars", label: "Regulars" },
  { key: "new", label: "New" },
  { key: "close", label: "One stamp away" },
  { key: "away", label: "Away 30 days" },
];

const cell = (customer: CustomerListItem, id: string) => {
  const program = customer.programs.find((p) => p.id === id);
  return program
    ? `${program.progress} / ${program.stampsRequired}${program.ready ? `, ${program.ready} free` : ""}`
    : "—";
};

/** design-handoff/source/PainelClientes. Filters and search ask the API (API-S8); the page URL stays clean. */
export function CustomersScreen({ initial }: { initial: CustomerListItem[] }) {
  const [filter, setFilter] = useState<CustomerFilter>("all");
  const [search, setSearch] = useState("");
  const [list, setList] = useState(initial);
  const [error, setError] = useState<string | null>(null);
  const first = useRef(true);

  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      const params = new URLSearchParams({ filter });
      if (search.trim()) params.set("q", search.trim());
      api<{ customers: CustomerListItem[] }>(`/api/staff/customers?${params}`, { signal: controller.signal }).then(
        (result) => {
          setList(result.customers);
          setError(null);
        },
        (failure: unknown) => {
          if (controller.signal.aborted) return;
          setError(failure instanceof ApiError && !failure.retryable ? failure.message : NO_ANSWER);
        },
      );
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [filter, search]);

  return (
    <>
      <div className="topo">
        <div className="ch" role="group" aria-label="Group">
          {FILTERS.map((item) => (
            <Chip key={item.key} tone="neutral" selected={filter === item.key} onToggle={() => setFilter(item.key)}>
              {item.label}
            </Chip>
          ))}
        </div>
        <label style={{ flex: "0 1 280px", position: "relative", display: "block" }}>
          <span style={{ position: "absolute", left: "14px", top: "12px" }}>
            <Icon name="search" size={20} />
          </span>
          <input
            className="inp"
            type="search"
            aria-label="Find a customer"
            placeholder="Name or email"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ paddingLeft: "44px" }}
          />
        </label>
      </div>
      {error ? (
        <p className="aviso sm" role="alert">
          {error}
        </p>
      ) : null}
      {list.length ? (
        <div className="tw">
          <table className="tb" style={{ minWidth: "900px" }}>
            <thead>
              <tr>
                <th scope="col" style={{ width: "30%" }}>
                  Customer
                </th>
                <th scope="col" style={{ width: "12%" }}>
                  Coffee
                </th>
                <th scope="col" style={{ width: "12%" }}>
                  Bowls
                </th>
                <th scope="col" style={{ width: "14%" }}>
                  Sandwiches
                </th>
                <th scope="col" style={{ width: "16%" }}>
                  Last visit
                </th>
                <th scope="col" style={{ width: "16%" }}>
                  Gets offers
                </th>
              </tr>
            </thead>
            <tbody>
              {list.map((customer) => (
                <tr key={customer.id}>
                  <th scope="row">
                    <Link
                      className="foco"
                      href={`/staff/customers/${customer.id}` as Route}
                      style={{ color: "inherit" }}
                    >
                      <span style={{ display: "block" }}>
                        {customer.first_name} {customer.last_name}
                      </span>
                    </Link>
                    <span className="sm mu" style={{ display: "block", fontWeight: "400" }}>
                      {customer.email}
                    </span>
                  </th>
                  <td className="num">{cell(customer, "coffee")}</td>
                  <td className="num">{cell(customer, "bowl")}</td>
                  <td className="num">{cell(customer, "sandwich")}</td>
                  <td>{lastVisit(customer.last_visit)}</td>
                  <td>{customer.marketing_opt_in ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="p">Nobody matches. Try another name or go back to “All”.</p>
      )}
    </>
  );
}
