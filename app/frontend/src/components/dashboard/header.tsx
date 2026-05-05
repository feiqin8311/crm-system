import React from "react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Button } from "@/components/ui/button";
import { Download, Search } from "lucide-react";

export function DashboardHeader() {
  return (
    <header className="minimal-header">
      <div className="minimal-header-left">
        <SidebarTrigger className="minimal-mobile-trigger" />
        <div id="module-breadcrumb" className="minimal-breadcrumb">
          {/* Breadcrumb injected by legacy-app.js */}
        </div>
      </div>

      <div className="minimal-header-right">
        <div id="header-filters" className="minimal-header-filters">
          {/* Filters injected by legacy-app.js */}
        </div>

        <button type="button" className="minimal-icon-button minimal-search-button" aria-label="搜索">
          <Search size={18} />
          <span className="minimal-shortcut">⌘K</span>
        </button>

        <Button id="export-btn" variant="outline" size="sm" className="minimal-export-button">
          <Download className="size-4" />
          <span>导出</span>
        </Button>

      </div>
    </header>
  );
}
