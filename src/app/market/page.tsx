            {/* Tier Tour & Tutorial Video Switcher */}
            <div className="bg-[#0d0d0d] border border-[#2a2a2a] rounded-2xl overflow-hidden shadow-lg">
              <div className="px-3 pt-2.5 pb-2 border-b border-[#1e1e1e] flex items-center justify-between gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  Select Video Tour
                </span>
                <div className="grid grid-cols-3 gap-1 bg-[#141414] border border-[#262626] p-0.5 rounded-lg">
                  <button
                    type="button"
                    onClick={() => handleSelectTourTier('free')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                      selectedTourTier === 'free'
                        ? 'bg-[#ff8c00] text-black shadow-[0_0_10px_rgba(255,140,0,0.25)]'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Free Tier
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTourTier('artist')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                      selectedTourTier === 'artist'
                        ? 'bg-[#ff8c00] text-black shadow-[0_0_10px_rgba(255,140,0,0.25)]'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Artist Tier
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSelectTourTier('label')}
                    className={`px-2.5 py-1 rounded-md text-[10px] font-bold transition-all cursor-pointer ${
                      selectedTourTier === 'label'
                        ? 'bg-[#ff8c00] text-black shadow-[0_0_10px_rgba(255,140,0,0.25)]'
                        : 'text-neutral-400 hover:text-white'
                    }`}
                  >
                    Label Tier
                  </button>
                </div>
              </div>
