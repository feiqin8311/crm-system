"use client";

import React, { useState, useEffect } from "react";
import {
  Sidebar,
  SidebarContent,
  useSidebar,
} from "@/components/ui/sidebar";
import { 
  LayoutDashboard, 
  Handshake, 
  Users, 
  Package, 
  FileText, 
  ShoppingCart, 
  Truck, 
  Wallet,
  ChevronLeft,
} from "lucide-react";

const navItems = [
  { title: "总览", icon: LayoutDashboard, module: "dashboard", section: "OVERVIEW" },
  { title: "供应商管理", icon: Handshake, module: "suppliers", section: "MANAGEMENT" },
  { title: "客户管理", icon: Users, module: "customers", section: "MANAGEMENT" },
  { title: "产品清单", icon: Package, module: "products", section: "MANAGEMENT" },
  { title: "销售订单", icon: FileText, module: "salesOrders", section: "ORDERS" },
  { title: "采购订单", icon: ShoppingCart, module: "purchaseOrders", section: "ORDERS" },
  { title: "发货管理", icon: Truck, module: "shipments", section: "ORDERS" },
  { title: "财务流水", icon: Wallet, module: "financeEntries", section: "FINANCE" },
];

const sectionLabels = ["OVERVIEW", "MANAGEMENT", "ORDERS", "FINANCE"];

export function DashboardSidebar(
  props: React.ComponentProps<typeof Sidebar>
) {
  const [activeModule, setActiveModule] = useState("dashboard");
  const { state, toggleSidebar } = useSidebar();

  useEffect(() => {
    const handleModuleSwitch = (e) => {
      const module = e.detail?.module;
      if (module) setActiveModule(module);
    };
    window.addEventListener('module-switched', handleModuleSwitch);
    return () => window.removeEventListener('module-switched', handleModuleSwitch);
  }, []);

  const handleNavClick = (moduleName) => {
    setActiveModule(moduleName);
  };

  return (
    <Sidebar collapsible="icon" className="minimal-sidebar" {...props}>
      <SidebarContent className="minimal-sidebar-content">
        <button
          className="minimal-sidebar-collapse-btn"
          type="button"
          onClick={toggleSidebar}
          aria-label={state === "collapsed" ? "展开侧边栏" : "收缩侧边栏"}
          title={state === "collapsed" ? "展开侧边栏" : "收缩侧边栏"}
        >
          <ChevronLeft size={16} />
        </button>
        <div className="minimal-logo" aria-label="CRM Minimal">
          <svg width="34" height="34" viewBox="0 0 200 200" fill="none" xmlns="http://www.w3.org/2000/svg">
            <path d="M28 130L62 72C69 60 86 60 93 72L111 104L128 72C136 57 158 60 162 77L176 130" stroke="#00A76F" strokeWidth="24" strokeLinecap="round" strokeLinejoin="round"/>
            <circle cx="178" cy="132" r="10" fill="#00A76F"/>
          </svg>
          <span>CRM</span>
        </div>

        <nav className="minimal-nav" aria-label="CRM 模块导航">
          {sectionLabels.map((section) => (
            <div className="minimal-nav-section" key={section}>
              <h4 className="minimal-nav-title">{section}</h4>
              <ul>
                {navItems.filter((item) => item.section === section).map((item) => {
                  const Icon = item.icon;
                  const active = activeModule === item.module;

                  return (
                    <li key={item.module}>
                      <button
                        type="button"
                        className={`minimal-nav-item nav-item ${active ? "active-light active" : ""}`}
                        onClick={() => handleNavClick(item.module)}
                        data-module={item.module}
                        aria-current={active ? "page" : undefined}
                      >
                        <span className="minimal-nav-icon"><Icon size={18} /></span>
                        <span className="minimal-nav-label">{item.title}</span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </SidebarContent>
    </Sidebar>
  );
}
