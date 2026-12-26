import { ChevronDown, ChevronRight, LogOut } from 'lucide-react';
import { memo, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useShallow } from 'zustand/react/shallow';

import { CollapsedNavFlyout } from '@/components/layout/collapsed-nav-flyout';
import { SidebarTooltip, SidebarTooltipProvider } from '@/components/layout/sidebar-tooltip';
import {
  SIDEBAR_COLLAPSED_WIDTH,
  SIDEBAR_MAX_WIDTH,
  useSidebarResize,
} from '@/components/layout/use-sidebar-resize';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { navigationConfig } from '@/config/navigation';
import { preloadRouteChunk } from '@/lib/route-preloader';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store';
import type { NavItem } from '@/types/navigation';

export const AppSidebar = memo(function AppSidebar() {
  // Chetini sudrab kenglik sozlanadi; juda tor qilinsa faqat ikonkalar qoladi
  const { collapsed, width, dragging, handleProps, toggle } = useSidebarResize();
  const navigate = useNavigate();
  const location = useLocation();
  const { user, logout } = useAuthStore(useShallow((s) => ({ user: s.user, logout: s.logout })));
  // Foydalanuvchi qo'lda yopib qo'ygan guruhlar (aktiv bo'lsa default ochiq turadi)
  const [userToggleState, setUserToggleState] = useState<
    Record<string, { pathname: string; open: boolean }>
  >({});

  const handleLogout = async () => {
    await logout();
    navigate('/login', { replace: true });
  };

  // Filter navigation items dynamically based on the authenticated user's role (fail-closed)
  const userRole = user?.role || '';
  const isRootSuperAdmin = userRole === 'SUPER_ADMIN' && user?.is_root === true;
  const allowedItems = userRole
    ? navigationConfig.filter(
        (item) =>
          !item.hidden &&
          (item.allowedRoles.includes('*') || item.allowedRoles.includes(userRole)) &&
          (!item.requiresRoot || isRootSuperAdmin),
      )
    : [];

  const mainItems = allowedItems.filter((i) => i.category === 'main');
  const recordItems = allowedItems.filter((i) => i.category === 'records');
  const analyticsItems = allowedItems.filter((i) => i.category === 'analytics');
  const operationItems = allowedItems.filter((i) => i.category === 'operations');
  const systemItems = allowedItems.filter(
    (i) => i.category === 'management' || i.category === 'system',
  );

  const isGroupExpanded = (item: NavItem, isGroupActive: boolean): boolean => {
    const manual = userToggleState[item.id];
    if (manual && manual.pathname === location.pathname) {
      return manual.open;
    }
    return isGroupActive;
  };

  const isItemGroupActive = (item: NavItem): boolean =>
    location.pathname === item.path ||
    Boolean(item.children?.some((child) => location.pathname === child.path)) ||
    (item.path !== '/' && location.pathname.startsWith(`${item.path}/`));

  const handleParentGroupClick = (item: NavItem) => {
    const isGroupActive = isItemGroupActive(item);

    if (!isGroupActive) {
      // Boshqa sahifadan bosilganda default 1-ko'rinishga o'tadi va accordion ochiladi
      setUserToggleState((prev) => ({
        ...prev,
        [item.id]: { pathname: item.path, open: true },
      }));
      navigate(item.path);
      return;
    }

    if (location.pathname !== item.path) {
      // 2-ko'rinishdan ota tugma bosilganda default 1-ko'rinishga qaytadi va ochiq qoladi
      setUserToggleState((prev) => ({
        ...prev,
        [item.id]: { pathname: item.path, open: true },
      }));
      navigate(item.path);
      return;
    }

    // Allaqaqachon default 1-ko'rinishda turganda accordionni ochish/yopish
    const currentlyOpen = isGroupExpanded(item, isGroupActive);
    setUserToggleState((prev) => ({
      ...prev,
      [item.id]: { pathname: location.pathname, open: !currentlyOpen },
    }));
  };

  const renderNavGroup = (title: string, items: NavItem[]) => {
    if (items.length === 0) return null;

    return (
      <div className="space-y-1">
        {collapsed ? (
          <div className="mx-3 mb-2 h-px bg-border" aria-hidden="true" />
        ) : (
          <div className="px-3 py-1 text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
            {title}
          </div>
        )}
        {items.map((item) => {
          const Icon = item.icon;
          const hasChildren = Boolean(item.children && item.children.length > 0);

          if (collapsed) {
            const isActive =
              item.path === '/' ? location.pathname === '/' : isItemGroupActive(item);
            if (hasChildren) {
              return <CollapsedNavFlyout key={item.id} item={item} isActive={isActive} />;
            }
            return (
              <SidebarTooltip key={item.id} label={item.title}>
                <NavLink
                  to={item.path}
                  end={item.path === '/'}
                  aria-label={item.title}
                  onMouseEnter={() => preloadRouteChunk(item.path)}
                  onFocus={() => preloadRouteChunk(item.path)}
                  className={cn(
                    'flex h-11 w-full items-center justify-center rounded-lg transition-all',
                    isActive
                      ? 'bg-primary text-primary-foreground shadow-sm shadow-primary/25'
                      : 'text-primary hover:bg-muted/60',
                  )}
                >
                  <Icon className="h-5 w-5 shrink-0" />
                </NavLink>
              </SidebarTooltip>
            );
          }

          if (hasChildren && item.children) {
            const isGroupActive = isItemGroupActive(item);
            const isExpanded = isGroupExpanded(item, isGroupActive);

            return (
              <div key={item.id} className="space-y-0.5">
                <button
                  type="button"
                  onMouseEnter={() => preloadRouteChunk(item.path)}
                  onFocus={() => preloadRouteChunk(item.path)}
                  onClick={() => handleParentGroupClick(item)}
                  aria-expanded={isExpanded}
                  className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all group cursor-pointer ${
                    isGroupActive
                      ? 'bg-primary/10 text-primary font-semibold'
                      : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isGroupActive
                          ? 'text-primary'
                          : 'text-muted-foreground group-hover:text-foreground'
                      }`}
                    />
                    <span className="truncate">{item.title}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.badge && (
                      <Badge
                        variant="secondary"
                        className={`text-[9px] px-1.5 py-0 ${
                          isGroupActive
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {item.badge}
                      </Badge>
                    )}
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform duration-200 ${
                        isExpanded ? 'rotate-180' : 'rotate-0'
                      } ${isGroupActive ? 'text-primary' : 'text-muted-foreground'}`}
                    />
                  </div>
                </button>

                {/* Accordion ichki ko'rinishlar (silliq ochiladi) */}
                <div
                  className={`grid transition-[grid-template-rows,opacity] duration-200 ease-out ${
                    isExpanded ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'
                  }`}
                >
                  <div className="overflow-hidden">
                    <div className="ml-3 pl-2.5 pt-1 pb-0.5 border-l border-border/80 space-y-0.5">
                      {item.children.map((child) => {
                        const ChildIcon = child.icon;
                        return (
                          <NavLink
                            key={child.id}
                            to={child.path}
                            end
                            onMouseEnter={() => preloadRouteChunk(child.path)}
                            onFocus={() => preloadRouteChunk(child.path)}
                            className={({ isActive }) =>
                              `flex items-center justify-between px-2.5 py-2 rounded-md text-xs font-medium transition-all group ${
                                isActive
                                  ? 'bg-primary/10 text-primary font-semibold border border-transparent'
                                  : 'text-muted-foreground hover:text-foreground hover:bg-muted/60 border border-transparent'
                              }`
                            }
                          >
                            {({ isActive }) => (
                              <>
                                <div className="flex items-center gap-2 min-w-0">
                                  <ChildIcon
                                    className={`h-4 w-4 shrink-0 ${
                                      isActive ? 'text-primary' : 'text-muted-foreground'
                                    }`}
                                  />
                                  <span className="truncate">{child.title}</span>
                                </div>
                                {child.badge && (
                                  <Badge
                                    variant="secondary"
                                    className={`text-[9px] px-1.5 py-0 shrink-0 ${
                                      isActive
                                        ? 'bg-primary text-primary-foreground'
                                        : 'bg-primary/10 text-primary'
                                    }`}
                                  >
                                    {child.badge}
                                  </Badge>
                                )}
                              </>
                            )}
                          </NavLink>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            );
          }

          return (
            <NavLink
              key={item.id}
              to={item.path}
              end={item.path === '/'}
              onMouseEnter={() => preloadRouteChunk(item.path)}
              onFocus={() => preloadRouteChunk(item.path)}
              className={({ isActive }) =>
                `flex items-center justify-between px-3 py-2 rounded-lg text-xs font-medium transition-all group ${
                  isActive
                    ? 'bg-primary/10 text-primary font-semibold'
                    : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'
                }`
              }
            >
              {({ isActive }) => (
                <>
                  <div className="flex items-center gap-2.5">
                    <Icon
                      className={`h-4 w-4 shrink-0 ${
                        isActive
                          ? 'text-primary'
                          : 'text-muted-foreground group-hover:text-foreground'
                      }`}
                    />
                    <span className="truncate">{item.title}</span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    {item.badge && (
                      <Badge
                        variant="secondary"
                        className={`text-[9px] px-1.5 py-0 ${
                          isActive
                            ? 'bg-primary text-primary-foreground'
                            : 'bg-primary/10 text-primary'
                        }`}
                      >
                        {item.badge}
                      </Badge>
                    )}
                    <ChevronRight
                      className={`h-3 w-3 opacity-0 group-hover:opacity-100 transition-opacity ${
                        isActive ? 'opacity-100 text-primary' : 'text-muted-foreground'
                      }`}
                    />
                  </div>
                </>
              )}
            </NavLink>
          );
        })}
      </div>
    );
  };

  return (
    <SidebarTooltipProvider>
      <aside
        data-print-hide
        style={{ width }}
        className={cn(
          'relative z-20 border-r border-border/80 bg-card/60 backdrop-blur-md flex flex-col h-full shrink-0 select-none',
          !dragging && 'transition-[width] duration-200',
        )}
      >
        {/* O'lcham o'zgartirish chizig'i: sudrash, ikki marta bosish, ←/→ */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Menyu kengligini o‘zgartirish (ikki marta bosish — yig‘ish/ochish)"
          aria-valuemin={SIDEBAR_COLLAPSED_WIDTH}
          aria-valuemax={SIDEBAR_MAX_WIDTH}
          aria-valuenow={width}
          tabIndex={0}
          {...handleProps}
          className="group absolute inset-y-0 -right-1.5 z-30 w-3 cursor-col-resize touch-none outline-none"
        >
          <span
            className={cn(
              'absolute inset-y-0 left-1/2 w-0.5 -translate-x-1/2 transition-colors',
              dragging
                ? 'bg-primary'
                : 'bg-transparent group-hover:bg-primary/60 group-focus-visible:bg-primary',
            )}
          />
        </div>
        {/* 1. TOP HEADER (Fixed, Outside Scroll) */}
        <div
          className={cn(
            'h-16 border-b border-border/60 flex items-center shrink-0',
            collapsed ? 'justify-center px-2' : 'justify-between px-4',
          )}
        >
          <button
            type="button"
            onClick={toggle}
            aria-label={collapsed ? 'Menyuni ochish' : 'Menyuni yig‘ish'}
            aria-expanded={!collapsed}
            className="flex items-center gap-3 min-w-0 rounded-full text-left cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
          >
            <div className="h-11 w-11 shrink-0 rounded-full overflow-hidden transition-transform hover:scale-105 ring-1 ring-primary/30 shadow-md shadow-primary/20 bg-background">
              <img
                src="/photo_2026-11-30_09-54-11.jpg"
                alt="E-cyber logotipi"
                className="h-full w-full object-cover scale-[1.03]"
              />
            </div>
            <div className={cn('flex flex-col min-w-0', collapsed && 'hidden')}>
              <span className="font-bold text-base tracking-tight text-foreground truncate">
                E-cyber
              </span>
              <span className="text-[10px] text-muted-foreground font-mono truncate">
                Yagona Axborot Tizimi
              </span>
            </div>
          </button>
        </div>

        {/* 2. NAVIGATION AREA (Scrollable independently, overflow-y-auto) */}
        <div className={cn('flex-1 overflow-y-auto space-y-5', collapsed ? 'px-2.5 py-3' : 'p-3')}>
          {renderNavGroup('Ish yuritish', mainItems)}
          {renderNavGroup('Ma‘lumotlar bazasi', recordItems)}
          {renderNavGroup('Tahlil', analyticsItems)}
          {renderNavGroup('Operativ & Hududiy', operationItems)}
          {renderNavGroup('Boshqaruv & Tizim', systemItems)}
        </div>

        {/* 3. BOTTOM FOOTER WITH LOGOUT BUTTON (Fixed, completely outside scroll!) */}
        <div className="p-3 border-t border-border/60 bg-card/90 shrink-0 space-y-2">
          <div
            className={cn('flex items-center justify-between px-1 text-xs', collapsed && 'hidden')}
          >
            <span className="text-muted-foreground text-[11px]">Hodim:</span>
            <span className="font-mono font-bold text-primary text-[11px]">@{user?.username}</span>
          </div>

          <SidebarTooltip label="Tizimdan chiqish" enabled={collapsed}>
            <Button
              variant="outline"
              size="sm"
              onClick={handleLogout}
              aria-label="Tizimdan chiqish"
              className="w-full justify-center gap-2 text-destructive hover:bg-destructive/10 hover:text-destructive border-destructive/20 h-9 text-xs transition-colors"
            >
              <LogOut className={collapsed ? 'h-4 w-4' : 'h-3.5 w-3.5'} />
              {!collapsed && <span>Tizimdan chiqish</span>}
            </Button>
          </SidebarTooltip>
        </div>
      </aside>
    </SidebarTooltipProvider>
  );
});
